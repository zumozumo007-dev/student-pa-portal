"""Builds the Google Sheets starter files as .xlsx (uploaded to Drive and converted).
   - แม่แบบหน้าหลัก.xlsx : header-only template (tab VIRIYAH + VIRIYAH สลักหลัง)
   - หน้าหลัก_2027_ทดสอบ.xlsx : same structure with test rows from Mockup Data
   - ระบบ_Student_PA.xlsx : users / devices / edit history
"""
import json, sys, datetime, uuid
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import column_index_from_string

S = json.load(open('/tmp/schema.json'))
COLS = S['COLUMNS']
SRC = sys.argv[1]
OUT = sys.argv[2]

HEAD_FILL = PatternFill('solid', fgColor='E8E8ED')
CALC_FILL = PatternFill('solid', fgColor='EEF5FF')
SYS_FILL = PatternFill('solid', fgColor='F5F5F7')
THIN = Side(style='thin', color='D2D2D7')
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
FONT = 'Arial'

def header(ws):
    for c in COLS:
        cell = ws[f"{c['col']}1"]
        cell.value = c['label']
        cell.font = Font(name=FONT, bold=True, size=10)
        cell.fill = HEAD_FILL
        cell.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center')
        cell.border = BORDER
        w = 34 if c['key'] == 'school' else (14 if c['type'] in ('date', 'money', 'calc') else 12)
        ws.column_dimensions[c['col']].width = w
    ws.row_dimensions[1].height = 48
    ws.freeze_panes = 'C2'

def write_row(ws, r, values, rid):
    for c in COLS:
        cell = ws[f"{c['col']}{r}"]
        k = c['key']
        if c['type'] == 'calc':
            cell.value = c['f'].replace('{r}', str(r))
            cell.fill = CALC_FILL
        elif k == 'id':
            cell.value = rid
            cell.fill = SYS_FILL
        elif k in ('updatedBy', 'updatedAt'):
            cell.value = 'นำเข้าข้อมูลทดสอบ' if k == 'updatedBy' else datetime.datetime(2026, 12, 14, 5, 0)
            cell.fill = SYS_FILL
        else:
            v = values.get(k)
            if isinstance(v, str):
                v = v.strip()
                if v == '0' and c['type'] in ('int', 'money'):
                    v = 0
            cell.value = v
        cell.font = Font(name=FONT, size=10)
        cell.border = BORDER
        if c['type'] == 'date' or k == 'updatedAt':
            cell.number_format = 'dd/mm/yyyy' if k != 'updatedAt' else 'dd/mm/yyyy hh:mm'
        elif c['type'] in ('money',) or (c['type'] == 'calc' and k not in ('payStatus',)):
            cell.number_format = '#,##0;(#,##0);"-"'

def read_source():
    wb = openpyxl.load_workbook(SRC, data_only=True)
    ws = wb['VIRIYAH']
    main, endorse = [], []
    section = 'main'
    for r in range(4, ws.max_row + 1):
        a, b = ws[f'A{r}'].value, ws[f'B{r}'].value
        if a is None and isinstance(b, str) and b.strip() in ('รายชื่อนักเรียนเพิ่มเติม', 'แก้ไขข้อมูลผู้เอาประกัน'):
            section = 'endorse'; continue
        if not b or not isinstance(a, (int, float)):
            continue
        vals = {}
        for c in COLS:
            if c['type'] in ('calc', 'sys'):
                continue
            v = ws[f"{c['col']}{r}"].value
            if c['type'] == 'yn' and v not in (None, ''):
                v = 'Y'
            vals[c['key']] = v
        (main if section == 'main' else endorse).append(vals)
    return main, endorse

def build_year_book(path, rows_main, rows_end):
    wb = openpyxl.Workbook()
    ws = wb.active; ws.title = 'VIRIYAH'
    ws2 = wb.create_sheet('VIRIYAH สลักหลัง')
    for sheet, rows in ((ws, rows_main), (ws2, rows_end)):
        header(sheet)
        for i, v in enumerate(rows):
            v = dict(v); v['no'] = i + 1
            write_row(sheet, i + 2, v, 'R' + uuid.uuid4().hex[:10])
    wb.save(path)

def build_system(path):
    wb = openpyxl.Workbook()
    tabs = {
        'ผู้ใช้': ['อีเมล', 'ชื่อ', 'บทบาท', 'สถานะ', 'เพิ่มโดย', 'วันที่เพิ่ม'],
        'อุปกรณ์': ['รหัสเครื่อง', 'รุ่นเครื่อง (ระบบ)', 'เจ้าของเครื่อง (พิมพ์เอง)', 'แอป', 'สถานะ', 'เข้าใช้ล่าสุด'],
        'ประวัติการแก้ไข': ['เวลา', 'ผู้แก้ไข', 'ปี', 'แท็บ', 'รหัสแถว', 'โรงเรียน', 'คอลัมน์', 'ค่าเดิม', 'ค่าใหม่'],
        'บริษัท': ['ชื่อบริษัท (ชื่อแท็บ)', 'ลำดับ', 'สถานะ'],
    }
    first = True
    for name, cols in tabs.items():
        ws = wb.active if first else wb.create_sheet(name)
        if first: ws.title = name; first = False
        for i, h in enumerate(cols, 1):
            c = ws.cell(1, i, h)
            c.font = Font(name=FONT, bold=True, size=10); c.fill = HEAD_FILL; c.border = BORDER
            ws.column_dimensions[c.column_letter].width = 26
        ws.freeze_panes = 'A2'
    wb['บริษัท'].append(['VIRIYAH', 1, 'ใช้งาน'])
    wb.save(path)

main, endorse = read_source()
print('main', len(main), 'endorse', len(endorse))
build_year_book(f'{OUT}/แม่แบบหน้าหลัก.xlsx', [], [])
build_year_book(f'{OUT}/หน้าหลัก.xlsx', main, endorse)
build_system(f'{OUT}/ระบบ Student PA.xlsx')
