"""Read-only exchange data cached for browsing. All routes require the normal access guard."""
import json
from ..bitunix import spot_service
from ..bitunix.spot import KINDS
from ..http.router import ApiError, route


@route('GET','/api/bitunix/spot-status')
def status(req):
    return spot_service.status(req.con)


@route('POST','/api/bitunix/spot-sync',tx=False,mutates=False)
def sync(req):
    return spot_service.run(req.json)


@route('POST','/api/bitunix/spot-options')
def options(req):
    spot_service.options(req.con,req.json)
    return spot_service.status(req.con)


@route('GET','/api/bitunix/spot-records')
def records(req):
    kind=req.arg('kind','balances')
    if kind not in KINDS: raise ApiError('Unknown Spot record type')
    offset=max(0,req.int_arg('offset'))
    out={'rows':[],'total':0,'offset':offset}
    if not req.con.execute("SELECT 1 FROM sqlite_master WHERE name='bitunix_spot_active'").fetchone(): return out
    where=' FROM bitunix_spot_rows WHERE kind=? AND owner=(SELECT owner FROM bitunix_spot_active WHERE slot=1)'
    out['total']=req.con.execute('SELECT COUNT(*)'+where,(kind,)).fetchone()[0]
    rows=req.con.execute('SELECT row_json'+where+' ORDER BY stamp DESC,pair,rid LIMIT 50 OFFSET ?',(kind,offset))
    out['rows']=[json.loads(r[0]) for r in rows]
    return out

