/**
 * Student PA Portal – backend (Google Apps Script web app).
 * The web app on GitHub Pages sends POST requests here with a Google ID token.
 * Data lives in Google Sheets inside the "Student PA" Drive folder:
 *   Student PA / <ปี> / หน้าหลัก   (one tab per company, plus "<company> สลักหลัง")
 *   Student PA / ระบบ Student PA     (ผู้ใช้, อุปกรณ์, ประวัติการแก้ไข, บริษัท)
 *   Student PA / แม่แบบหน้าหลัก       (copied when a new year is opened)
 *
 * All account-specific values are in CONFIG. When moving to production,
 * change only this block (and config.js on the web side).
 */
var CONFIG = {
  ROOT_FOLDER_ID: '10mJWGXh0wzy7aIDB_BiE5noavoo76K3U',               // โฟลเดอร์ Student PA
  SYSTEM_SHEET_ID: '1Ng3GyjEyudPzG1W218NveLbwXcTvquBM11MExB_KHVw',   // ระบบ Student PA
  TEMPLATE_ID: '149_KzKMI-FbQgB9E6fJFx-BGqGvSV_ItMMCxBMCxAMc',       // แม่แบบหน้าหลัก
  GOOGLE_CLIENT_ID: '',                                              // OAuth Client ID (same as config.js)
  MAIN_FILE_NAME: 'หน้าหลัก',
  ENDORSE_SUFFIX: ' สลักหลัง',
  ACTIVE: 'ใช้งาน'
};

// Filled from Schema.gs on first use (Apps Script file load order is not guaranteed).
var COLS, NCOL, KEY_INDEX;
function ensureSchema_() {
  if (COLS) return;
  COLS = PA_SCHEMA.COLUMNS; NCOL = COLS.length; KEY_INDEX = {};
  COLS.forEach(function (c, i) { KEY_INDEX[c.key] = i; });
}

/* ---------------- entry points ---------------- */
function doGet() {
  return json_({ ok: true, data: 'Student PA API is running' });
}

function doPost(e) {
  try {
    ensureSchema_();
    var req = JSON.parse(e.postData.contents || '{}');
    var user = authenticate_(req.idToken);
    var fn = ACTIONS[req.action];
    if (!fn) throw new Error('ไม่รู้จักคำสั่ง ' + req.action);
    return json_({ ok: true, data: fn(req, user) });
  } catch (err) {
    return json_({ ok: false, error: err.authError ? 'auth' : String(err.message || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- auth ---------------- */
function authError_(msg) { var e = new Error(msg); e.authError = true; return e; }

function authenticate_(idToken) {
  if (!idToken) throw authError_('no token');
  var cache = CacheService.getScriptCache();
  var key = 'tok_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, idToken));
  var email = cache.get(key);
  if (!email) {
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw authError_('invalid token');
    var info = JSON.parse(res.getContentText());
    if (info.aud !== CONFIG.GOOGLE_CLIENT_ID) throw authError_('wrong client');
    if (String(info.email_verified) !== 'true') throw authError_('email not verified');
    email = String(info.email).toLowerCase();
    cache.put(key, email, 600);
  }
  var owner = String(Session.getEffectiveUser().getEmail()).toLowerCase();
  if (email === owner) return { email: email, name: 'เจ้าของระบบ', role: 'admin', isOwner: true };
  var u = readUsers_().filter(function (x) { return x.email === email && x.status === CONFIG.ACTIVE; })[0];
  if (!u) throw new Error('บัญชี ' + email + ' ยังไม่ได้รับสิทธิ์เข้า Portal กรุณาแจ้งเจ้าของระบบ');
  return { email: email, name: u.name, role: u.role, isOwner: false };
}

function assertAdmin_(user) { if (user.role !== 'admin') throw new Error('บัญชีนี้ดูได้อย่างเดียว แก้ไขไม่ได้'); }
function assertOwner_(user) { if (!user.isOwner) throw new Error('เฉพาะเจ้าของระบบเท่านั้น'); }

/* ---------------- actions ---------------- */
var ACTIONS = {
  init: function (req, user) {
    var years = listYears_();
    if (!years.length) throw new Error('ยังไม่มีโฟลเดอร์ปีใน Student PA กรุณาสร้างโฟลเดอร์ปี เช่น 2027');
    var cur = Number(Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy'));
    var def = years.indexOf(String(cur)) >= 0 ? String(cur) : years.reduce(function (best, y) {
      return Math.abs(Number(y) - cur) < Math.abs(Number(best) - cur) ? y : best;
    }, years[0]);
    return {
      user: user, years: years, defaultYear: def, companies: listCompanies_(),
      yearNote: def !== String(cur) ? 'ยังไม่มีโฟลเดอร์ปี ' + cur + ' กำลังแสดงปี ' + def : ''
    };
  },

  list: function (req) {
    var sh = companySheet_(yearBook_(req.year), req.company, req.type, true);
    return readRows_(sh);
  },

  listAll: function (req) {
    var ss = yearBook_(req.year), out = {};
    listCompanies_().forEach(function (c) {
      var m = companySheet_(ss, c, 'main', false), en = companySheet_(ss, c, 'endorse', false);
      out[c] = { main: m ? readRows_(m) : [], endorse: en ? readRows_(en) : [] };
    });
    return out;
  },

  save: function (req, user) {
    assertAdmin_(user);
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var ss = yearBook_(req.year), sh = companySheet_(ss, req.company, req.type, true);
      var tz = ss.getSpreadsheetTimeZone();
      var rowIndex = req.id ? findRow_(sh, req.id) : -1;
      if (req.id && rowIndex < 0) throw new Error('ไม่พบแถวนี้ อาจถูกลบไปแล้ว กรุณาโหลดหน้าใหม่');
      var isNew = rowIndex < 0;
      if (isNew) rowIndex = Math.max(sh.getLastRow() + 1, 2);
      var old = isNew ? [] : sh.getRange(rowIndex, 1, 1, NCOL).getValues()[0];
      var id = req.id || 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
      var row = [], changes = [], vals = req.values || {};
      COLS.forEach(function (c, i) {
        if (c.type === 'calc') { row.push(c.f.replace(/\{r\}/g, rowIndex)); return; }
        if (c.key === 'no') { row.push(isNew ? rowIndex - 1 : old[i]); return; }
        if (c.key === 'id') { row.push(id); return; }
        if (c.key === 'updatedBy') { row.push(user.email); return; }
        if (c.key === 'updatedAt') { row.push(new Date()); return; }
        var v = vals.hasOwnProperty(c.key) ? toCell_(c, vals[c.key]) : (isNew ? '' : old[i]);
        var before = isNew ? '' : fromCell_(c, old[i], tz), after = fromCell_(c, v, tz);
        if (String(before) !== String(after)) changes.push([c.label, before, after]);
        row.push(v);
      });
      sh.getRange(rowIndex, 1, 1, NCOL).setValues([row]);
      if (changes.length) logHistory_(user, req, id, String(vals.school || old[KEY_INDEX.school] || ''), changes);
      SpreadsheetApp.flush();
      return rowToObj_(sh.getRange(rowIndex, 1, 1, NCOL).getValues()[0], tz);
    } finally {
      lock.releaseLock();
    }
  },

  history: function (req) {
    var sh = systemSheet_('ประวัติการแก้ไข'), n = sh.getLastRow();
    if (n < 2) return [];
    return sh.getRange(2, 1, n - 1, 9).getValues()
      .filter(function (r) { return r[4] === req.id; })
      .reverse().slice(0, 200)
      .map(function (r) {
        return { at: r[0] instanceof Date ? Utilities.formatDate(r[0], 'Asia/Bangkok', 'dd/MM/yyyy HH:mm') : String(r[0]), by: r[1], column: r[6], oldValue: String(r[7]), newValue: String(r[8]) };
      });
  },

  addCompany: function (req, user) {
    assertAdmin_(user);
    var name = String(req.name || '').trim();
    if (!name || /[\[\]\*\?\/\\:]/.test(name) || name.length > 60) throw new Error('ชื่อบริษัทใช้ตัวอักษร [ ] * ? / \\ : ไม่ได้');
    var sh = systemSheet_('บริษัท'), list = listCompanies_();
    if (list.indexOf(name) < 0) sh.appendRow([name, list.length + 1, CONFIG.ACTIVE]);
    return listCompanies_();
  },

  users: function (req, user) { assertOwner_(user); return readUsers_(); },

  addUser: function (req, user) {
    assertOwner_(user);
    var email = String(req.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
    if (readUsers_().some(function (u) { return u.email === email; })) throw new Error('มีอีเมลนี้อยู่แล้ว');
    systemSheet_('ผู้ใช้').appendRow([email, String(req.name || ''), req.role === 'viewer' ? 'viewer' : 'admin', CONFIG.ACTIVE, user.email, new Date()]);
    return readUsers_();
  },

  toggleUser: function (req, user) {
    assertOwner_(user);
    var sh = systemSheet_('ผู้ใช้'), n = sh.getLastRow();
    if (n < 2) return [];
    var vals = sh.getRange(2, 1, n - 1, 4).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).toLowerCase() === String(req.email).toLowerCase()) {
        sh.getRange(i + 2, 4).setValue(vals[i][3] === CONFIG.ACTIVE ? 'ปิด' : CONFIG.ACTIVE);
      }
    }
    return readUsers_();
  }
};

/* ---------------- Drive & Sheets helpers ---------------- */
function rootFolder_() { return DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID); }

function listYears_() {
  var it = rootFolder_().getFolders(), ys = [];
  while (it.hasNext()) { var n = it.next().getName(); if (/^\d{4}$/.test(n)) ys.push(n); }
  return ys.sort();
}

function yearFolder_(year) {
  if (!/^\d{4}$/.test(String(year))) throw new Error('ปีไม่ถูกต้อง');
  var it = rootFolder_().getFoldersByName(String(year));
  if (!it.hasNext()) throw new Error('ไม่พบโฟลเดอร์ปี ' + year);
  return it.next();
}

/* Opens <ปี>/หน้าหลัก, creating it from the template the first time a year is used. */
function yearBook_(year) {
  var folder = yearFolder_(year);
  var it = folder.getFilesByName(CONFIG.MAIN_FILE_NAME);
  while (it.hasNext()) {
    var f = it.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) return SpreadsheetApp.openById(f.getId());
  }
  var copy = DriveApp.getFileById(CONFIG.TEMPLATE_ID).makeCopy(CONFIG.MAIN_FILE_NAME, folder);
  return SpreadsheetApp.openById(copy.getId());
}

/* Tab for a company: "VIRIYAH" or "VIRIYAH สลักหลัง". Creates it with the header when create is true. */
function companySheet_(ss, company, type, create) {
  if (!company) throw new Error('ยังไม่ได้เลือกบริษัท');
  var name = company + (type === 'endorse' ? CONFIG.ENDORSE_SUFFIX : '');
  var sh = ss.getSheetByName(name);
  if (sh || !create) return sh;
  sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, NCOL).setValues([COLS.map(function (c) { return c.label; })])
    .setFontWeight('bold').setBackground('#e8e8ed').setWrap(true).setVerticalAlignment('middle').setHorizontalAlignment('center');
  sh.setFrozenRows(1); sh.setFrozenColumns(2); sh.setRowHeight(1, 48);
  return sh;
}

function systemSheet_(name) {
  var sh = SpreadsheetApp.openById(CONFIG.SYSTEM_SHEET_ID).getSheetByName(name);
  if (!sh) throw new Error('ไม่พบแท็บ ' + name + ' ในไฟล์ระบบ Student PA');
  return sh;
}

function listCompanies_() {
  var sh = systemSheet_('บริษัท'), n = sh.getLastRow();
  if (n < 2) return ['VIRIYAH'];
  return sh.getRange(2, 1, n - 1, 3).getValues()
    .filter(function (r) { return r[0] && r[2] === CONFIG.ACTIVE; })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); })
    .map(function (r) { return String(r[0]).trim(); });
}

function readUsers_() {
  var sh = systemSheet_('ผู้ใช้'), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 4).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) { return { email: String(r[0]).trim().toLowerCase(), name: r[1], role: r[2] === 'viewer' ? 'viewer' : 'admin', status: r[3] }; });
}

function logHistory_(user, req, id, school, changes) {
  var now = new Date(), sheetName = req.company + (req.type === 'endorse' ? CONFIG.ENDORSE_SUFFIX : '');
  var rows = changes.map(function (c) { return [now, user.email, req.year, sheetName, id, school, c[0], c[1], c[2]]; });
  var sh = systemSheet_('ประวัติการแก้ไข');
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

/* ---------------- rows ---------------- */
function readRows_(sh) {
  var n = sh.getLastRow();
  if (n < 2) return [];
  var tz = sh.getParent().getSpreadsheetTimeZone();
  var data = sh.getRange(2, 1, n - 1, NCOL).getValues(), out = [], fix = [];
  data.forEach(function (r, i) {
    if (!String(r[KEY_INDEX.school]).trim()) return;
    if (!r[KEY_INDEX.id]) {   // a row typed straight into the sheet: give it an id
      r[KEY_INDEX.id] = 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
      fix.push([i + 2, r[KEY_INDEX.id]]);
    }
    out.push(rowToObj_(r, tz));
  });
  fix.forEach(function (f) { sh.getRange(f[0], KEY_INDEX.id + 1).setValue(f[1]); });
  return out;
}

function findRow_(sh, id) {
  var n = sh.getLastRow();
  if (n < 2) return -1;
  var ids = sh.getRange(2, KEY_INDEX.id + 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return -1;
}

function rowToObj_(r, tz) {
  var o = {};
  COLS.forEach(function (c, i) { o[c.key] = fromCell_(c, r[i], tz); });
  return o;
}

function fromCell_(c, v, tz) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, tz, c.key === 'updatedAt' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  if (c.type === 'yn') return String(v).trim() ? 'Y' : '';
  return v;
}

function toCell_(c, v) {
  if (v === null || v === undefined || v === '') return '';
  if (c.type === 'date') {
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : String(v);
  }
  if (c.type === 'int' || c.type === 'money') { var n = Number(v); return isNaN(n) ? String(v) : n; }
  if (c.type === 'yn') return String(v).trim() ? 'Y' : '';
  var s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;   // never let typed text become a formula
}

/* Run once from the editor to grant permissions and check the setup. */
function checkSetup() {
  ensureSchema_();
  Logger.log('Owner: ' + Session.getEffectiveUser().getEmail());
  Logger.log('Years: ' + listYears_().join(', '));
  Logger.log('Companies: ' + listCompanies_().join(', '));
  Logger.log('Users: ' + readUsers_().length);
  Logger.log('Client ID set: ' + (CONFIG.GOOGLE_CLIENT_ID ? 'yes' : 'NO – fill CONFIG.GOOGLE_CLIENT_ID'));
}
