"""Health, full data snapshot, backup and restore."""
import sqlite3
from datetime import datetime
from hashlib import sha256
from ..config import DATA_DIR

from .. import __version__
from ..db import current_rev
from ..http.router import ApiError, route
from ..services import backup, snapshot
from ..security.storage import efs_status


@route('GET', '/api/health', tx=False)
def health(req):
    return {'ok': True, 'app': 'daybook-local', 'workspace': sha256(str(DATA_DIR.resolve()).lower().encode()).hexdigest(), 'version': __version__}


@route('GET', '/api/storage-status', tx=False)
def storage_status(req):
    return {'efs': efs_status(DATA_DIR)}


@route('GET', '/api/rev', tx=False)
def rev(req):
    return {'rev': current_rev()}


@route('GET', '/api/data')
def data(req):
    return snapshot.build(req.con)


@route('GET', '/api/backup')
def backup_download(req):
    out = snapshot.build(req.con, full=True)
    out['backupCreatedAt'] = datetime.now().isoformat(timespec='seconds')
    out['backupVersion'] = __version__
    return out


@route('POST', '/api/restore')
def restore(req):
    try:
        backup.restore(req.con, req.json)
    except sqlite3.IntegrityError:
        raise ApiError('Backup contains inconsistent records / رکوردهای فایل پشتیبان ناسازگارند')
    return {'ok': True}
