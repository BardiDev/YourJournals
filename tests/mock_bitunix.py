from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
import json, os, time
NOW = int(time.time()*1000)
H = 3600*1000
DATA = {
 '/api/v1/futures/position/get_pending_positions': [
   {'positionId':'P100','symbol':'ETHUSDT','qty':'0.5','entryValue':'1500','side':'LONG','positionMode':'ONE_WAY','marginMode':'ISOLATION','leverage':10,'fee':'0.4','funding':'0.01','realizedPNL':'0','margin':'150','unrealizedPNL':'12.5','liqPrice':'2750','marginRate':'0.05','avgOpenPrice':'3000','ctime':NOW-5*H,'mtime':NOW-H}],
 '/api/v1/futures/tpsl/get_pending_orders': [
   {'id':'t1','positionId':'P100','symbol':'ETHUSDT','tpPrice':'3300','tpQty':'0.5','slPrice':'2900','slQty':'0.5'}],
 '/api/v1/futures/account': {'marginCoin':'USDT','available':'250.5','frozen':'0','margin':'150','transfer':'250.5','positionMode':'ONE_WAY','crossUnrealizedPNL':'0','isolationUnrealizedPNL':'12.5','bonus':'0'},
 '/api/v1/futures/position/get_history_positions': {'total':'2','positionList':[
   {'positionId':'H1','symbol':'BTCUSDT','maxQty':'0.01','entryPrice':'60000','closePrice':'61200','liqQty':'0','side':'LONG','positionMode':'ONE_WAY','marginMode':'ISOLATION','leverage':10,'fee':'0.7','funding':'0','realizedPNL':'12','liqPrice':'0','ctime':NOW-48*H,'mtime':NOW-40*H},
   {'positionId':'H2','symbol':'SOLUSDT','maxQty':'10','entryPrice':'150','closePrice':'155','liqQty':'0','side':'SHORT','positionMode':'ONE_WAY','marginMode':'ISOLATION','leverage':5,'fee':'1.0','funding':'0','realizedPNL':'-50.0','liqPrice':'0','ctime':NOW-30*H,'mtime':NOW-26*H}]},
 '/api/v1/futures/trade/get_pending_orders': {'total':1,'orderList':[
   {'orderId':'p1','symbol':'ETHUSDT','status':'NEW','side':'BUY','ctime':NOW-H}]},
 '/api/v1/futures/trade/get_history_trades': {'total':2,'tradeList':[
   {'tradeId':'fill1','orderId':'o1','symbol':'BTCUSDT','qty':'0.006','price':'60000','fee':'0.08','ctime':NOW-48*H},
   {'tradeId':'fill2','orderId':'o1','symbol':'BTCUSDT','qty':'0.004','price':'60000','fee':'0.05','ctime':NOW-48*H}]},
 '/api/v1/futures/tpsl/get_history_orders': {'total':1,'orderList':[
   {'id':'s1','positionId':'H2','symbol':'SOLUSDT','slPrice':'155','ctime':NOW-30*H}]},
 '/api/v1/futures/trade/get_history_orders': {'total':'1','orderList':[
   {'orderId':'o1','symbol':'BTCUSDT','side':'BUY','reduceOnly':False,'slPrice':'59400','tpPrice':'61800','ctime':NOW-48*H,'mtime':NOW-48*H}]},
}
class Hd(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        p = urlparse(self.path).path
        if p == '/api/v1/futures/trade/get_history_orders' and parse_qs(urlparse(self.path).query).get('queryCanceled') == ['true']:
            body = {'code':0,'data':{'total':0,'orderList':[]}}
        elif p in DATA:
            body = {'code':0,'data':DATA[p],'msg':'ok'}
        else:
            body = {'code':2,'msg':'nope '+p}
        raw = json.dumps(body).encode()
        self.send_response(200); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(raw))); self.end_headers(); self.wfile.write(raw)
HTTPServer(('127.0.0.1',int(os.getenv('DAYBOOK_MOCK_PORT', '9911'))),Hd).serve_forever()
