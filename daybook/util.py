"""Small pure helpers shared across the backend (no I/O)."""
from datetime import datetime


def as_text(v):
    return '' if v is None else str(v)


def as_float(v):
    try:
        if v in (None, ''): return None
        return float(v)
    except (TypeError, ValueError):
        return None


def ms_to_local(ms):
    try:
        dt = datetime.fromtimestamp(int(ms) / 1000)
    except (TypeError, ValueError, OSError):
        return ''
    return dt.strftime('%Y-%m-%dT%H:%M')


def num_or_blank(v):
    n = as_float(v)
    return '' if n is None else n


def base_symbol(symbol):
    s = as_text(symbol).upper()
    for quote in ('USDT', 'USDC', 'USD'):
        if s.endswith(quote) and len(s) > len(quote):
            return s[:-len(quote)]
    return s


def pick(row, *keys):
    for k in keys:
        v = row.get(k)
        if v not in (None, ''):
            return v
    return None


def norm_side(v):
    s = as_text(v).strip().upper()
    if s in ('BUY', 'LONG'):
        return 'LONG'
    if s in ('SELL', 'SHORT'):
        return 'SHORT'
    return s
