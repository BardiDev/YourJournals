"""Authenticated encryption for secrets stored in the local database, using only the standard library.

Construction: HMAC-SHA256 in counter mode as the keystream (a PRF stream cipher) with a fresh random 16-byte nonce,
plus an encrypt-then-MAC tag (HMAC-SHA256 over nonce+ciphertext, compared in constant time). Keys are derived from a
random 256-bit master key stored in `data/.vault.key` (owner-only permissions where the OS supports it).

What this protects: a copied/leaked database file or backup. What it cannot protect: someone who already has full
access to your user account (they can read the key file as well). Use a read-only exchange key either way."""
import base64
import hashlib
import hmac
import os
import secrets
import threading

from ..config import KEY_PATH

PREFIX = 'enc:v1:'
_lock = threading.Lock()
_master = None


def _master_key():
    global _master
    with _lock:
        if _master is not None:
            return _master
        if KEY_PATH.exists():
            raw = KEY_PATH.read_bytes()
            if len(raw) == 32:
                _master = raw
                return _master
        raw = secrets.token_bytes(32)
        fd = os.open(KEY_PATH, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'wb') as f:
            f.write(raw)
        try:
            os.chmod(KEY_PATH, 0o600)
        except OSError:
            pass
        _master = raw
        return _master


def _derive(label):
    return hmac.new(_master_key(), label, hashlib.sha256).digest()


def _keystream(key, nonce, length):
    out, counter = bytearray(), 0
    while len(out) < length:
        out += hmac.new(key, nonce + counter.to_bytes(8, 'big'), hashlib.sha256).digest()
        counter += 1
    return bytes(out[:length])


def is_encrypted(value):
    return isinstance(value, str) and value.startswith(PREFIX)


def encrypt(text):
    data = text.encode('utf-8')
    nonce = secrets.token_bytes(16)
    cipher = bytes(a ^ b for a, b in zip(data, _keystream(_derive(b'enc'), nonce, len(data))))
    tag = hmac.new(_derive(b'mac'), nonce + cipher, hashlib.sha256).digest()
    return PREFIX + base64.urlsafe_b64encode(nonce + cipher + tag).decode('ascii')


def decrypt(value):
    """Returns the plain text, or '' when the value is empty, damaged or was encrypted with another key."""
    if not value:
        return ''
    if not is_encrypted(value):
        return value  # legacy plain value, migrated on startup
    try:
        blob = base64.urlsafe_b64decode(value[len(PREFIX):].encode('ascii'))
        nonce, cipher, tag = blob[:16], blob[16:-32], blob[-32:]
        if not hmac.compare_digest(tag, hmac.new(_derive(b'mac'), nonce + cipher, hashlib.sha256).digest()):
            return ''
        return bytes(a ^ b for a, b in zip(cipher, _keystream(_derive(b'enc'), nonce, len(cipher)))).decode('utf-8')
    except Exception:
        return ''
