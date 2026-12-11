"""The request handler: guard -> route -> JSON/static response. Keeps cross-cutting concerns in one place."""
import gzip
import json
import sys
import traceback
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from .. import __version__
from ..config import MAX_BODY
from ..db import bump_rev, transaction
from ..security import guard, access
from . import static
from .router import ApiError, Request, resolve

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; "
       "font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'")


class Handler(BaseHTTPRequestHandler):
    server_version = 'Daybook/' + __version__
    protocol_version = 'HTTP/1.1'

    # never log query strings or bodies (they can contain dates, ids, search text)
    def log_message(self, fmt, *args):
        try:
            line = args[0].split(' ')
            print('[Daybook] %s %s %s' % (line[0], line[1].split('?')[0], args[1] if len(args) > 1 else ''))
        except Exception:
            pass

    # ------------------------------------------------------------ response helpers
    def _send(self, body, ctype, status=200, headers=None):
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
        self.send_header('Content-Security-Policy', CSP)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def _json(self, data, status=200):
        raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        headers = {'Cache-Control': 'no-store'}
        if 'gzip' in (self.headers.get('Accept-Encoding') or '') and len(raw) > 1024:
            raw = gzip.compress(raw, 5)
            headers['Content-Encoding'] = 'gzip'
        self._send(raw, 'application/json; charset=utf-8', status, headers)

    def _body_json(self):
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            raise ApiError('Bad Content-Length')
        if size < 0:
            raise ApiError('Invalid request length')
        limit = 128 * 1024 * 1024 if self.path == '/api/restore' else MAX_BODY
        if size > limit:
            raise ApiError('Request too large / حجم درخواست بیش از حد مجاز است', 413)
        if not size:
            return {}
        data = json.loads(self.rfile.read(size).decode('utf-8') or '{}')
        if not isinstance(data, dict):
            raise ApiError('JSON object expected')
        return data

    # ------------------------------------------------------------ dispatch
    def do_GET(self):
        self._dispatch('GET')

    def do_HEAD(self):
        self._dispatch('GET')

    def do_POST(self):
        self._dispatch('POST')

    def do_DELETE(self):
        self._dispatch('DELETE')

    def _dispatch(self, method):
        u = urlparse(self.path)
        problem = guard.check(method, u.path, self.headers)
        if problem:
            return self._json({'error': 'Forbidden: ' + problem}, 403)
        if not u.path.startswith('/api/'):
            return self._static(u.path) if method == 'GET' else self._json({'error': 'Not found'}, 404)
        if u.path not in access.PUBLIC and not access.authorized(self.headers):
            return self._json({'error':'Daybook is locked / دفتر قفل است'},401)
        if u.path.startswith('/api/access/'):
            action = u.path.removeprefix('/api/access/')
            if (method, action) != ('GET', 'status') and method != 'POST':
                return self._json({'error':'Method not allowed'},405)
            try:
                payload = self._body_json() if method == 'POST' else {}
                return self._json(access.handle(action,payload,self.headers))
            except ApiError as exc:
                return self._json({'error':str(exc)},exc.status)
            except (TypeError, ValueError, OSError):
                return self._json({'error':'Access configuration unavailable'},400)
        found = resolve(method, u.path)
        if not found:
            return self._json({'error': 'Not found'}, 404)
        fn, tx, mutates = found
        try:
            req = Request(method, u.path, parse_qs(u.query), self._body_json() if method != 'GET' else {}, self.headers)
            if tx:
                with transaction() as con:
                    con.execute('BEGIN IMMEDIATE' if mutates else 'BEGIN')
                    req.con = con
                    result = fn(req)
            else:
                result = fn(req)
            if mutates:
                bump_rev()
            if isinstance(result, tuple):
                return self._json(result[0], result[1])
            return self._json(result)
        except ApiError as e:
            return self._json({'error': str(e)}, e.status)
        except KeyError as e:
            return self._json({'error': 'Missing field: ' + str(e).strip("'")}, 400)
        except (ValueError, TypeError, json.JSONDecodeError) as e:
            return self._json({'error': str(e)}, 400)
        except Exception:
            traceback.print_exc(file=sys.stderr)
            return self._json({'error': 'Internal error / خطای داخلی'}, 500)

    def _static(self, path):
        f = static.resolve(path)
        if not f:
            return self._json({'error': 'Not found'}, 404)
        headers, body = static.representation(f, self.headers.get('Accept-Encoding') or '')
        etag = headers['ETag']
        if self.headers.get('If-None-Match') == etag:
            self.send_response(304)
            self.send_header('ETag', etag)
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Vary', 'Accept-Encoding')
            self.end_headers()
            return
        self._send(body(), static.TYPES[f.suffix.lower()], 200, headers)
