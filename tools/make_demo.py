"""Writes demo-data.js (sample rows for demo mode) from the test หน้าหลัก.xlsx.
   School names and free-text fields are replaced with made-up ones, because the repo is public."""
import json, sys, datetime, openpyxl
S = json.load(open('/tmp/schema.json'))
wb = openpyxl.load_workbook(sys.argv[1])
out = {'companies': ['VIRIYAH'], 'data': {'2027': {'VIRIYAH': {}}}}
for tab, key, n in (('VIRIYAH', 'main', 40), ('VIRIYAH สลักหลัง', 'endorse', 40)):
    ws = wb[tab]; rows = []
    for r in range(2, min(ws.max_row, n + 1) + 1):
        o = {}
        for c in S['COLUMNS']:
            if c['type'] in ('calc',) or c['key'] in ('no', 'updatedBy', 'updatedAt'): continue
            v = ws[f"{c['col']}{r}"].value
            if isinstance(v, datetime.datetime): v = v.strftime('%Y-%m-%d')
            if v is None: continue
            if isinstance(v, float) and v.is_integer(): v = int(v)
            o[c['key']] = v
        o['school'] = ('โรงเรียนตัวอย่าง ' if key == 'main' else 'โรงเรียนตัวอย่างสลักหลัง ') + str(r - 1)
        for k in ('subAgent', 'commPaid'): o.pop(k, None)
        if 'payChannel' in o: o['payChannel'] = 'โอนเข้าบัญชี'
        rows.append(o)
    out['data']['2027']['VIRIYAH'][key] = rows
open('demo-data.js', 'w', encoding='utf-8').write('/* Sample rows for demo mode (from the test data). */\nwindow.PA_DEMO = ' + json.dumps(out, ensure_ascii=False) + ';\n')
print('ok', len(out['data']['2027']['VIRIYAH']['main']))
