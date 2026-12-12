"""Central configuration: paths, network binding and limits. Everything can be overridden by environment variables."""
import os
from pathlib import Path

APP_VERSION = '0.8.3'

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get('DAYBOOK_DATA', ROOT / 'data'))
WEB_DIR = ROOT / 'web'
DB_PATH = DATA_DIR / 'daybook.sqlite3'
KEY_PATH = DATA_DIR / '.vault.key'            # random key that encrypts API credentials at rest
LEGACY_CRED_PATH = DATA_DIR / 'bitunix_credentials.json'   # <= v6 stored credentials here in plain text

HOST = os.environ.get('HOST', '127.0.0.1')
PORT = int(os.environ.get('PORT', '8765'))
EXTRA_ALLOWED_HOSTS = {h.strip().lower() for h in os.environ.get('DAYBOOK_ALLOWED_HOSTS', '').split(',') if h.strip()}

MAX_BODY = 8_000_000                           # bytes; restore files can be large
BITUNIX_BASE = os.environ.get('BITUNIX_BASE', 'https://fapi.bitunix.com')

SYNC_MIN_MINUTES = 5                           # never poll the exchange faster than this
SYNC_DEFAULT_MINUTES = 15
SYNC_FIRST_HISTORY_DAYS = 30                   # first automatic sync after install/restart without history
SYNC_AUTO_HISTORY_DAYS = 7                     # later automatic syncs only need the recent window

DATA_DIR.mkdir(mode=0o700,parents=True,exist_ok=True)
