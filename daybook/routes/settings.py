"""Generic key/value preferences. Secrets and server-managed keys are refused here."""
from ..db import set_setting
from ..http.router import ApiError, route
from ..services.snapshot import PROTECTED_SETTINGS

MAX_VALUE = 400_000


@route('POST', '/api/settings')
def save(req):
    for k, v in req.json.items():
        key = str(k)
        if key in PROTECTED_SETTINGS or key.startswith('seeded_variables_') or len(key) > 80:
            continue
        value = str(v)
        if len(value) > MAX_VALUE:
            raise ApiError('Value too large for ' + key)
        set_setting(req.con, key, value)
    return {'ok': True}
