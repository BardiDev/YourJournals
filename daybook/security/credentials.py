"""Exchange credentials: stored encrypted in the settings table, never returned to the browser."""
import json

from ..config import LEGACY_CRED_PATH
from ..db import connect, get_setting, set_setting
from . import vault

KEY_SETTING, SECRET_SETTING = 'bitunix_api_key', 'bitunix_api_secret'


def load(con=None):
    own = con is None
    con = con or connect()
    try:
        return vault.decrypt(get_setting(con, KEY_SETTING, '')).strip(), vault.decrypt(get_setting(con, SECRET_SETTING, '')).strip()
    finally:
        if own:
            con.close()


def store(con, api_key, secret):
    set_setting(con, KEY_SETTING, vault.encrypt(api_key.strip()))
    set_setting(con, SECRET_SETTING, vault.encrypt(secret.strip()))


def hint(api_key):
    return ('…' + api_key[-4:]) if len(api_key) >= 8 else ''


def migrate_legacy():
    """<= v6 kept credentials in plain text (a JSON file *and* the settings table). Encrypt them once and delete the file."""
    con = connect()
    try:
        key = get_setting(con, KEY_SETTING, '')
        secret = get_setting(con, SECRET_SETTING, '')
        if LEGACY_CRED_PATH.exists():
            try:
                legacy = json.loads(LEGACY_CRED_PATH.read_text(encoding='utf-8'))
            except Exception:
                legacy = {}
            key = key or legacy.get('apiKey', '')
            secret = secret or legacy.get('apiSecret', '')
            try:
                LEGACY_CRED_PATH.write_text('{}', encoding='utf-8')  # overwrite before unlinking
                LEGACY_CRED_PATH.unlink()
            except OSError:
                pass
        if key and secret and not (vault.is_encrypted(key) and vault.is_encrypted(secret)):
            store(con, vault.decrypt(key), vault.decrypt(secret))
        con.commit()
    finally:
        con.close()
