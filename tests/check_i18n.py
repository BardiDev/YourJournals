"""Verifies the two locale files stay in sync with each other and with the code.
Run:  python tests/check_i18n.py"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, 'web', 'js')

def load(name):
    text = open(os.path.join(JS, 'locales', name + '.js'), encoding='utf-8').read()
    return dict(re.findall(r'^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)",?$', text, re.M))

fa, en = load('fa'), load('en')
problems = []
for k in sorted(set(fa) ^ set(en)):
    problems.append(f'key only in {"fa" if k in fa else "en"}: {k}')
for k in sorted(set(fa) & set(en)):
    if set(re.findall(r'\{(\w+)\}', fa[k])) != set(re.findall(r'\{(\w+)\}', en[k])):
        problems.append(f'placeholder mismatch: {k}')

used, prefixes = set(), set()
for dp, _, fs in os.walk(JS):
    if 'locales' in dp:
        continue
    for f in fs:
        if not f.endswith('.js'):
            continue
        src = open(os.path.join(dp, f), encoding='utf-8').read()
        used |= set(re.findall(r"""\bt(?:Default)?\(\s*['"]([A-Za-z0-9_.]+)['"]""", src))
        prefixes |= set(re.findall(r"""\bt\(\s*['"]([A-Za-z0-9_]+\.)['"]\s*\+""", src))
        used |= set(re.findall(r"""\[\s*'[a-z_]+'\s*,\s*'((?:tr|p|tt|rte)\.[a-z_]+)'""", src))
for k in sorted(used):
    if k.endswith('.'):
        continue
    if k not in en:
        problems.append(f'used but missing: {k}')
dyn = {'nav.': 'home journal goals trades calendar rules tools variables settings'.split(), 'o.': 'win loss be open'.split(),
       'tf.p.': 'open closed wins losses nosl today week month'.split(), 'tt.': 'positions tp sl fees funding'.split(),
       'csv.f.': 'symbol side entry_price exit_price quantity leverage margin fee funding pnl open_time close_time'.split(),
       'ev.c.': 'personal work trade family health reminder'.split(), 'set.texts.': 'nav hero widgets pages'.split(),
       'jsec.': [f'{s}.{k}' for s in 'day_events thoughts_feelings self_insight tomorrow_focus free_note'.split() for k in ('title', 'prompt')],
       'w.': 'journal_today trade_today kpi_journal kpi_trading chart_mood chart_pnl tasks goals rules open_positions account recent_journals performance recent_trades calendar'.split(),
       'var.': [f'{k}.{x}' for k in 'symbols exchanges vision mental_states strategies confirmations timeframes fee_rates risks mistakes trackings feelings journal_sections habits trade_checklist goal_lists'.split() for x in ('title', 'desc')]}
for pre, names in dyn.items():
    for n in names:
        if pre + n not in en:
            problems.append(f'dynamic key missing: {pre}{n}')
unused = sorted(k for k in en if k not in used and not any(k.startswith(p) for p in dyn) and not any(k.startswith(p) for p in prefixes))
print(f'{len(en)} keys in each locale; {len(used)} referenced statically; {len(unused)} possibly unused')
if '-v' in sys.argv:
    print('possibly unused:', ' '.join(unused))
for p in problems:
    print('PROBLEM', p)
sys.exit(1 if problems else 0)
