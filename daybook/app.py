"""Application entry point: initialise storage, start the background sync, serve HTTP."""
from http.server import ThreadingHTTPServer

from . import routes  # noqa: F401  (registers every route)
from .bitunix import scheduler, spot_service
from .config import APP_VERSION, DATA_DIR, DB_PATH, HOST, PORT
from .db import init_db
from .http.server import Handler
from .security import credentials


def main():
    init_db()
    credentials.migrate_legacy()
    scheduler.start()
    spot_service.start()
    print(f'\nDaybook Local {APP_VERSION} is running.')
    print(f'Open: http://127.0.0.1:{PORT}' if HOST in ('127.0.0.1', 'localhost') else f'Open: http://{HOST}:{PORT}')
    print(f'Data: {DB_PATH}   (folder: {DATA_DIR})')
    print('Background sync is on: Bitunix is read every 15 minutes by default (Settings > Bitunix).')
    if HOST not in ('127.0.0.1', 'localhost', '::1'):
        print('WARNING: the server is reachable from other machines. keep HOST=127.0.0.1 even when the optional access lock is enabled.')
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nDaybook stopped.')
    finally:
        spot_service.stop()
        scheduler.stop()
        server.server_close()
