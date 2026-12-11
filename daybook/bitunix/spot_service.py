"""Independently scheduled Spot account reads, with encrypted account credentials."""
import json
import re
import threading
import time
from contextlib import closing

from ..db import bump_rev, connect, get_json_setting, get_setting, set_setting
from ..security import credentials, vault
from .spot import sync_spot

_lock = threading.Lock()
_stop = threading.Event()
SECRET_SETTINGS = {'spot_api_key','spot_api_secret','spot_last'}


def status(con):
    try:
        days=max(1,min(3650,int(get_setting(con,'spot_days','30'))))
    except (TypeError,ValueError):
        days=30
    return {'ready':bool(get_setting(con,'spot_api_key')), 'running':_lock.locked(),
            'auto':get_setting(con,'spot_auto','1')=='1', 'pairs':get_setting(con,'spot_pairs','BTCUSDT ETHUSDT'),
            'days':days, 'last':get_json_setting(con,'spot_last',{})}


def options(con, data):
    if 'pairs' in data:
        pairs = list(dict.fromkeys(re.split(r'[,،\s]+',str(data['pairs']).strip().upper())))
        if any(s and not re.fullmatch(r'[A-Z0-9][A-Z0-9_/-]{1,39}',s) for s in pairs):
            raise ValueError('Invalid Spot symbol')
        set_setting(con,'spot_pairs',' '.join(filter(None,pairs)))
    if 'historyDays' in data:
        days=int(data['historyDays'])
        if not 1<=days<=3650: raise ValueError('Choose between 1 and 3650 Spot history days')
        set_setting(con,'spot_days',days)
    if 'auto' in data: set_setting(con,'spot_auto','1' if data['auto'] is True else '0')


def run(data):
    if not _lock.acquire(blocking=False):
        raise ValueError('Spot sync already running')
    try:
        with closing(connect()) as con:
            # Validate proposed options without locking the database during network requests.
            options(con,data)
            cfg=status(con)
            con.rollback()
            if data.get('useFutures') is True:
                key, secret=credentials.load(con)
            elif data.get('apiKey') or data.get('apiSecret'):
                key,secret=str(data.get('apiKey','')).strip(),str(data.get('apiSecret','')).strip()
            else:
                key=vault.decrypt(get_setting(con,'spot_api_key',''))
                secret=vault.decrypt(get_setting(con,'spot_api_secret',''))
            if not key or not secret: raise ValueError('Enter a read-only Spot key and secret')
            result=sync_spot(con,key,secret,cfg['pairs'],cfg['days'])
            result['at']=int(time.time())
            replacement=data.get('apiKey') or data.get('apiSecret') or data.get('useFutures')
            if replacement and not result['sources'].get('balances',{}).get('ok'):
                con.rollback()
                raise ValueError('Spot account verification failed. Existing credentials were kept.')
            if replacement:
                set_setting(con,'spot_api_key',vault.encrypt(key))
                set_setting(con,'spot_api_secret',vault.encrypt(secret))
            options(con,data)
            set_setting(con,'spot_last',json.dumps(result))
            con.commit()
            bump_rev()
            return result
    finally:
        _lock.release()


def _loop():
    next_try=0
    while not _stop.wait(20):
        if time.monotonic()<next_try or _lock.locked(): continue
        try:
            with closing(connect()) as con:
                cfg=status(con)
                interval=max(5,min(240,int(get_setting(con,'sync_interval_min','15'))))*60
            if cfg['auto'] and cfg['ready'] and time.time()-cfg['last'].get('at',0)>=interval:
                run({})
        except Exception:
            next_try=time.monotonic()+300


def start():
    threading.Thread(target=_loop,name='daybook-spot',daemon=True).start()


def stop():
    _stop.set()

