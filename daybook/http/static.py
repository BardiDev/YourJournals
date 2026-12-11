"""Static file serving for the web/ folder: strict path handling, ETag revalidation and cached gzip."""
import gzip
from functools import lru_cache
from pathlib import Path

from ..config import WEB_DIR

TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
}
COMPRESSIBLE = {'.html', '.js', '.mjs', '.css', '.json', '.svg'}
_root = WEB_DIR.resolve()


def resolve(url_path):
    """Maps a URL path to a file inside web/, or None. Rejects traversal, hidden files and unknown extensions."""
    rel = url_path.lstrip('/') or 'index.html'
    if rel.endswith('/'):
        rel += 'index.html'
    if any(part.startswith('.') for part in rel.split('/')):
        return None
    f = (_root / rel).resolve()
    try:
        f.relative_to(_root)
    except ValueError:
        return None
    if not f.is_file() or f.suffix.lower() not in TYPES:
        return None
    return f


@lru_cache(maxsize=160)
def _body(f, stamp, compress):
    body = f.read_bytes()
    return gzip.compress(body, 5) if compress else body


def representation(f, accept_encoding):
    st = f.stat()
    compress = f.suffix.lower() in COMPRESSIBLE and 'gzip' in accept_encoding and st.st_size > 600
    etag = '"%x-%x-%s"' % (st.st_mtime_ns, st.st_size, 'gz' if compress else 'raw')
    headers = {'ETag': etag, 'Cache-Control': 'no-cache', 'Vary': 'Accept-Encoding'}
    if compress:
        headers['Content-Encoding'] = 'gzip'
    return headers, lambda: _body(f, etag, compress)
