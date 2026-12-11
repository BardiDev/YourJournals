"""Freeze a position's questions, order and answer options independently of the template."""
import json


def template(con):
    rows = con.execute('SELECT key,label,options FROM trade_checklist_items WHERE active=1 ORDER BY sort_order,id')
    return [dict(key=r['key'], label=r['label'], options=json.loads(r['options'])) for r in rows]


def capture(payload, questions):
    if isinstance(payload.get('checklist_snapshot'), list):
        return
    snapshot = []
    for question in questions:
        answer = str(payload.get(question['key']) or '')
        options = list(question['options'])
        if answer and answer not in options:
            options.append(answer)
        snapshot.append(dict(question, options=options, answer=answer, confirmed=False))
    payload['checklist_snapshot'] = snapshot


def freeze_legacy_positions(con):
    """Keep pre-upgrade answers readable before any template change, including after an old backup restore."""
    questions = template(con)
    rows = con.execute("""SELECT id,payload FROM trade_entries WHERE status!='transfer'
                          AND payload NOT LIKE '%"checklist_snapshot"%'""")
    for row in rows:
        payload = json.loads(row['payload'])
        capture(payload, questions)
        con.execute('UPDATE trade_entries SET payload=? WHERE id=?', (json.dumps(payload, ensure_ascii=False), row['id']))

def valid(items):
    if not isinstance(items, list):
        return False
    for item in items:
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) for k in ('key', 'label', 'answer')):
            return False
        if not isinstance(item.get('options'), list) or not all(isinstance(x, str) for x in item['options']):
            return False
        if 'confirmed' in item and not isinstance(item['confirmed'], bool):
            return False
        if item['answer'] and item['answer'] not in item['options']:
            return False
    return True


