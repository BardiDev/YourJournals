import { deriveOf, entryDateOfTrade, exitDateOfTrade, isTransfer, payloadOf } from './trades.js';

function mentalState(value) {
  return typeof value === 'string' ? value.trim().normalize('NFC') : '';
}

function summarize(items, field) {
  const counts = new Map();
  for (const trade of items) {
    const label = mentalState(payloadOf(trade)[field]);
    if (label) counts.set(label, (counts.get(label) || 0) + 1);
  }
  const groups = [...counts].map(([label, count]) => ({ label, count }));
  groups.sort((a, b) => b.count - a.count);
  const tagged = groups.reduce((sum, group) => sum + group.count, 0);
  return {
    total: items.length,
    tagged,
    groups,
    leaders: groups.filter(group => group.count === groups[0]?.count),
  };
}

export function dayTradeReview(trades, date) {
  const opened = [];
  const closed = [];
  const records = [];
  if (date) {
    for (const trade of trades) {
      if (isTransfer(trade)) continue;
      const opensToday = entryDateOfTrade(trade) === date;
      const closesToday = trade.status === 'closed' && exitDateOfTrade(trade) === date;
      if (opensToday) opened.push(trade);
      if (closesToday) closed.push(trade);
      if (opensToday || closesToday) records.push(trade);
    }
  }
  const nets = closed.map(trade => deriveOf(trade, true).net).filter(Number.isFinite);
  return {
    opening: summarize(opened, 'entry_mental_state'),
    closing: summarize(closed, 'exit_mental_state'),
    records,
    realizedNet: nets.length ? nets.reduce((sum, net) => sum + net, 0) : null,
    missingNet: closed.length - nets.length,
  };
}
