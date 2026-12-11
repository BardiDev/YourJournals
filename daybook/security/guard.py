"""Request guard for a service that listens on localhost.

Two classic attacks target local web apps even though they only bind to 127.0.0.1:
  * DNS rebinding  - a malicious page resolves its own hostname to 127.0.0.1 and talks to us as if it were same-origin.
                     Defence: only accept requests whose Host header is one we know.
  * CSRF           - another site silently POSTs to http://127.0.0.1:8765. Defence: every /api call must carry a custom
                     header (browsers will not send it cross-origin without a CORS preflight, which we never grant) and,
                     when an Origin header exists, it must be our own origin."""
from urllib.parse import urlparse

from ..config import EXTRA_ALLOWED_HOSTS, PORT

HEADER_NAME, HEADER_VALUE = 'X-Daybook', '1'


def allowed_hosts():
    hosts = {f'127.0.0.1:{PORT}', f'localhost:{PORT}', f'[::1]:{PORT}', '127.0.0.1', 'localhost'}
    return hosts | EXTRA_ALLOWED_HOSTS


def check(method, path, headers):
    """Returns None when the request is acceptable, otherwise a short reason."""
    host = (headers.get('Host') or '').strip().lower()
    if host not in allowed_hosts():
        return 'Unknown host header'
    if path.startswith('/api/') and path != '/api/health':
        if headers.get(HEADER_NAME) != HEADER_VALUE:
            return 'Missing client header'
        origin = headers.get('Origin')
        if origin and (urlparse(origin).scheme not in ('http','https') or urlparse(origin).netloc.lower() != host):
            return 'Foreign origin'
    return None
