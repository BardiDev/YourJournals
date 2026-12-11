"""Pure functions that turn raw Bitunix rows into journal payloads (no network, no database)."""
from datetime import datetime

from ..util import as_text, as_float, num_or_blank, ms_to_local, base_symbol, pick, norm_side


def index_tpsl(rows):
    """Collect every TP/SL level for each open position. The primary level is the order covering the biggest qty."""
    by_pos = {}
    for row in rows:
        pid = as_text(row.get('positionId'))
        if not pid:
            continue
        slot = by_pos.setdefault(pid, {'sl': [], 'tp': []})
        sl_q = as_float(pick(row, 'slQty', 'qty')) or 0
        tp_q = as_float(pick(row, 'tpQty', 'qty')) or 0
        sl, tp = as_float(row.get('slPrice')), as_float(row.get('tpPrice'))
        if sl and sl > 0:
            slot['sl'].append((sl_q, sl))
        if tp and tp > 0:
            slot['tp'].append((tp_q, tp))
    out = {}
    for pid, slot in by_pos.items():
        item = {}
        if slot['sl']:
            item['exchange_sl_price'] = max(slot['sl'], key=lambda x: x[0])[1]
            item['sl_levels'] = [p for _, p in slot['sl']]
        if slot['tp']:
            item['exchange_tp_price'] = max(slot['tp'], key=lambda x: x[0])[1]
            item['tp_levels'] = [p for _, p in slot['tp']]
        out[pid] = item
    return out


def apply_pnl(payload, mode):
    raw = as_float(payload.get('realized_pnl_raw'))
    if raw is None:
        return
    fee = abs(as_float(payload.get('fee_paid')) or 0)
    funding = as_float(payload.get('funding')) or 0
    if mode == 'includes':
        net, gross = raw, raw + fee + funding
    else:
        gross, net = raw, raw - fee - funding
    payload['gross_pnl'] = round(gross, 8)
    payload['net_pnl'] = round(net, 8)
    payload['position_fees'] = round(fee + funding, 8)


def position_to_payload(row, tpsl, closed, mode='excludes'):
    symbol_raw = as_text(row.get('symbol'))
    entry = pick(row, 'avgOpenPrice', 'entryPrice')
    qty = pick(row, 'qty', 'maxQty')
    price, quantity = as_float(entry), as_float(qty)
    leverage = as_float(row.get('leverage'))
    margin = as_float(row.get('margin'))
    order_value = price * quantity if price is not None and quantity is not None else as_float(row.get('entryValue'))
    if (margin is None or margin <= 0) and order_value is not None and leverage:
        margin = order_value / leverage  # closed positions carry no margin field: derive it
    sltp = tpsl.get(as_text(row.get('positionId')), {})
    payload = {
        'exchange': 'Bitunix', 'market_type': 'futures', 'entry_type': 'Trade',
        'symbol': base_symbol(symbol_raw), 'bitunix_symbol': symbol_raw,
        'bitunix_position_id': as_text(row.get('positionId')),
        'side': norm_side(row.get('side')),
        'leverage': num_or_blank(leverage), 'entry_price': num_or_blank(entry),
        'quantity': num_or_blank(quantity), 'position_margin': num_or_blank(margin),
        'order_value': num_or_blank(order_value),
        'entry_datetime': ms_to_local(row.get('ctime')),
        'source': 'bitunix', 'margin_mode': as_text(row.get('marginMode')),
        'position_mode': as_text(row.get('positionMode')),
        'fee_paid': num_or_blank(row.get('fee')), 'funding': num_or_blank(row.get('funding')),
    }
    payload.update({k: v for k, v in sltp.items()})
    payload['bitunix_raw'] = {k: row[k] for k in row}
    if closed:
        payload['actual_exit_price'] = num_or_blank(row.get('closePrice'))
        payload['exit_datetime'] = ms_to_local(row.get('mtime'))
        payload['realized_pnl_raw'] = num_or_blank(row.get('realizedPNL'))
        payload['margin_closed_pct'] = 100
        apply_pnl(payload, mode)
    else:
        payload['unrealized_pnl'] = num_or_blank(row.get('unrealizedPNL'))
        payload['realized_pnl_so_far'] = num_or_blank(row.get('realizedPNL'))
        liq = as_float(row.get('liqPrice'))
        payload['liquidation_price'] = liq if liq and liq > 0 else None
        payload['margin_rate'] = num_or_blank(row.get('marginRate'))
        payload['exchange_synced_at'] = datetime.now().isoformat(timespec='seconds')
    return payload


def _is_reduce_only(v):
    return str(v).strip().lower() in ('1', 'true', 'yes')


def recover_levels(pos_row, orders, tpsl_hist, linked_order_ids=()):
    """Closed positions have no SL/TP on the exchange any more. Try the order and TP/SL history for the levels
    that were attached when the position was opened. Returns {'stop_loss_price':..,'take_profit_price':..}."""
    pid = as_text(pos_row.get('positionId'))
    found = {}
    mine = [r for r in tpsl_hist if as_text(r.get('positionId')) == pid]
    mine.sort(key=lambda r: as_float(r.get('ctime')) or 0)
    for r in mine:
        if 'stop_loss_price' not in found and as_float(r.get('slPrice')):
            found['stop_loss_price'] = as_float(r.get('slPrice'))
        if 'take_profit_price' not in found and as_float(r.get('tpPrice')):
            found['take_profit_price'] = as_float(r.get('tpPrice'))
    if len(found) == 2:
        return found
    symbol, side = as_text(pos_row.get('symbol')), norm_side(pos_row.get('side'))
    for o in sorted(orders, key=lambda x: as_float(x.get('ctime')) or 0):
        if as_text(o.get('positionId')) != pid and as_text(o.get('orderId')) not in linked_order_ids:
            continue
        if as_text(o.get('symbol')) != symbol or _is_reduce_only(o.get('reduceOnly')):
            continue
        if norm_side(o.get('side')) != side:
            continue
        if 'stop_loss_price' not in found and as_float(o.get('slPrice')):
            found['stop_loss_price'] = as_float(o.get('slPrice'))
        if 'take_profit_price' not in found and as_float(o.get('tpPrice')):
            found['take_profit_price'] = as_float(o.get('tpPrice'))
    return found
