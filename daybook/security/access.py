"""Optional single-user authentication. Verifiers are outside the import/export database."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import threading
import time

from ..config import DATA_DIR, PORT
from ..http.router import ApiError

FILE = DATA_DIR / '.access.json'
LOCK = threading.RLock()
SESSIONS = {}
CHALLENGES = {}
ATTEMPTS = []
IDLE = 30 * 60
MAX_AGE = 8 * 3600
PUBLIC = {'/api/health', '/api/access/status', '/api/access/login',
          '/api/access/key-login-start', '/api/access/key-login-finish'}

try:
    from fido2.server import Fido2Server, reject_cross_origin
    from fido2.webauthn import AttestedCredentialData
except ImportError:
    Fido2Server = None


def config():
    try:
        data = json.loads(FILE.read_text(encoding='utf-8'))
    except FileNotFoundError:
        return None
    if not isinstance(data, dict) or not data.get('hash') or not data.get('salt'):
        raise ValueError('Invalid lock configuration')
    return data


def write(data):
    tmp = FILE.with_suffix('.tmp')
    fd = os.open(tmp, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(data, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, FILE)


def token(headers):
    return headers.get('X-Daybook-Session', '')


def authorized(headers):
    with LOCK:
        if not FILE.exists():
            return True
        now = time.monotonic()
        times = SESSIONS.get(token(headers))
        if times and now-times[0] < MAX_AGE and now-times[1] < IDLE:
            return True
        SESSIONS.pop(token(headers), None)
        return False


def session():
    now = time.monotonic()
    for key, times in list(SESSIONS.items()):
        if now-times[0]>=MAX_AGE or now-times[1]>=IDLE:
            del SESSIONS[key]
    while len(SESSIONS)>=32:
        del SESSIONS[next(iter(SESSIONS))]
    key = secrets.token_urlsafe(32)
    SESSIONS[key] = [now,now]
    return {'ok':True, 'session':key}


def attempt():
    now=time.monotonic()
    ATTEMPTS[:] = [x for x in ATTEMPTS if now-x < 60]
    if len(ATTEMPTS)>=6:
        raise ApiError('Try again in one minute / یک دقیقه بعد دوباره تلاش کن',429)
    ATTEMPTS.append(now)


def password(value, salt):
    return hashlib.pbkdf2_hmac('sha256', str(value)[:1025].encode(), bytes.fromhex(salt), 600_000).hex()


def check_password(data, value):
    attempt()
    if not data or not hmac.compare_digest(password(value,data['salt']),data['hash']):
        raise ApiError('Incorrect password / رمز نادرست است',403)
    ATTEMPTS.clear()


def handle(action, d, headers):
    with LOCK:
        if '/api/access/' + action not in PUBLIC and not authorized(headers):
            raise ApiError('Daybook is locked',401)
        data=config()
        if action=='status':
            return {'enabled': bool(data),'unlocked':authorized(headers),'passkey':bool(data and data.get('key')),
                    'supported':Fido2Server is not None}
        if action=='login':
            check_password(data,d.get('password',''))
            return session()
        if action=='configure':
            if data:
                check_password(data,d.get('current',''))
            value=d.get('password')
            if d.get('disable') is True and data:
                FILE.unlink()
            else:
                if not isinstance(value,str) or not 12<=len(value)<=1024:
                    raise ApiError('Use 12–1024 characters / رمز باید بین ۱۲ تا ۱۰۲۴ نویسه باشد')
                salt=secrets.token_hex(16)
                write({**(data or {}),'salt':salt,'hash':password(value,salt)})
            SESSIONS.clear()
            CHALLENGES.clear()
            return session() if FILE.exists() else {'ok':True}
        if action=='logout':
            SESSIONS.pop(token(headers),None)
            return {'ok':True}
        if action=='touch':
            if token(headers) in SESSIONS:
                SESSIONS[token(headers)][1]=time.monotonic()
            return {'ok':True}
        if action.startswith('key-'):
            return key_action(action, data, d, headers)
        raise ApiError('Not found',404)


def key_action(action, data, d, headers):
    if Fido2Server is None or not data:
        raise ApiError('Enable password protection and install passkey support first')
    origin=f'http://localhost:{PORT}'
    if headers.get('Origin')!=origin or headers.get('Host')!=f'localhost:{PORT}':
        raise ApiError('Passkeys require '+origin)
    server=Fido2Server({'id':'localhost','name':'Daybook'}, verify_origin=lambda o:o==origin,verify_top_origin=reject_cross_origin)
    server.timeout=60000
    cred=[AttestedCredentialData(base64.b64decode(data['key']))] if data.get('key') else []
    register=action.startswith('key-register')
    if action not in {'key-register-start','key-register-finish','key-login-start','key-login-finish'}:
        raise ApiError('Not found',404)
    if action.endswith('-start'):
        if register:
            check_password(data,d.get('current',''))
            options, state=server.register_begin({'id':b'daybook-owner','name':'Daybook owner','displayName':'Daybook'}, user_verification='required')
        else:
            if not cred:
                raise ApiError('No passkey registered')
            options, state=server.authenticate_begin(cred,user_verification='required')
        now=time.monotonic()
        for k,v in list(CHALLENGES.items()):
            if now>v[0]: del CHALLENGES[k]
        if len(CHALLENGES)>=32: raise ApiError('Try later',429)
        ticket=secrets.token_urlsafe(24)
        CHALLENGES[ticket]=(now+90,register,token(headers) if register else '',state)
        return {'options':dict(options),'ticket':ticket}
    item=CHALLENGES.pop(str(d.get('ticket','')),None)
    if not item or item[0]<time.monotonic() or item[1]!=register or (register and item[2]!=token(headers)):
        raise ApiError('Expired challenge',403)
    try:
        if register:
            result=server.register_complete(item[3],d['credential'])
            write({**data,'key':base64.b64encode(result.credential_data).decode()})
            return {'ok':True}
        server.authenticate_complete(item[3],cred,d['credential'])
        return session()
    except Exception as exc:
        raise ApiError('Passkey verification failed',403) from exc

