/* Student PA Portal – web app (GitHub Pages).
   Talks to the Apps Script backend (apps-script/Code.gs). With no API_URL in
   config.js it runs a demo backend in the browser with sample data. */
(function () {
  'use strict';
  var CFG = window.PA_CONFIG || {};
  var S = window.PA_SCHEMA;
  var DEMO = !CFG.API_URL;
  var COL = {};
  S.COLUMNS.forEach(function (c) { COL[c.key] = c; });

  var state = {
    user: null, years: [], year: null, companies: [], menu: 'main', company: null,
    view: 'overview', q: '', rows: [], loading: false, users: [], editing: null, draft: null, menuStart: 'dashboard'
  };

  var MENUS = [
    { section: 'เมนูหลัก' },
    { id: 'dashboard', label: 'Dashboard', glyph: '◎', color: '#1d1d1f' },
    { id: 'main', label: 'รายชื่อหลัก', glyph: 'ร', color: '#0071e3' },
    { id: 'endorse', label: 'สลักหลัง', glyph: 'ส', color: '#5e5ce6' },
    { id: 'remit', label: 'นำส่งเบี้ย', glyph: 'น', color: '#d70015', soon: true },
    { id: 'claim', label: 'Claim', glyph: 'C', color: '#c25e00', soon: true },
    { id: 'reserve', label: 'เงินสำรองจ่าย', glyph: '฿', color: '#1e7a3c', soon: true },
    { section: 'ตั้งค่า', ownerOnly: true },
    { id: 'users', label: 'ผู้ใช้และสิทธิ์', glyph: '⚙', color: '#636366', ownerOnly: true }
  ];

  /* ---------- helpers ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v;
    var n = Number(String(v).replace(/,/g, '').trim());
    return isNaN(n) ? 0 : n;
  }
  function fmtNum(v) {
    if (v === '' || v === null || v === undefined) return '';
    var n = num(v);
    if (n === 0) return '-';
    var s = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return n < 0 ? '(' + s + ')' : s;
  }
  function fmtDate(v) {
    if (!v) return '';
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v);
  }
  function isNumType(c) { return c.type === 'int' || c.type === 'money' || (c.type === 'calc' && c.key !== 'payStatus'); }
  function isAdmin() { return state.user && (state.user.isOwner || state.user.role === 'admin'); }

  /* Same formulas as the sheet (schema.js f:), used for live preview in the panel. */
  function compute(r) {
    var o = Object.assign({}, r);
    var O = num(o.st), P = num(o.tc), U = num(o.offerTc);
    o.total = O + P;
    o.tcFree = Math.floor(O * 10 / 100);
    o.tcNeed = P - o.tcFree;
    o.tcBuy = o.tcNeed <= 0 ? 0 : P - o.tcFree;
    o.discRate = num(o.planRate) - num(o.companyRate);
    o.marginRate = num(o.schoolRate) - num(o.companyRate);
    o.hDisc = num(o.hPlan) - num(o.hCompany);
    o.hMargin = num(o.hSchool) - num(o.hCompany);
    o.due = (O + o.tcBuy - U) * num(o.schoolRate) + (num(o.hSt) + num(o.hTc)) * num(o.hSchool);
    var xs = ['xResCo', 'xResAg', 'xClaim', 'xTeacherFee', 'xDonate', 'xSupportPrem', 'xMeal', 'xDirector', 'xEvent', 'xScholar', 'xBenefit', 'xTeamComm', 'xOtherClaim', 'xOtherReserve', 'xPostBank'];
    o.xTotal = xs.reduce(function (a, k) { return a + num(o[k]); }, 0);
    o.outstanding = o.due - (num(o.paid) + o.xTotal);
    o.payStatus = o.outstanding === 0 ? 'จ่ายครบ' : (o.outstanding < 0 ? 'จ่ายเกิน' : 'จ่ายไม่ครบ');
    o.commission = num(o.paid) - num(o.paidCompany);
    return o;
  }

  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function progress(on) {
    var p = $('progress');
    if (on) { p.classList.remove('done'); void p.offsetWidth; p.classList.add('on'); }
    else { p.classList.remove('on'); p.classList.add('done'); }
  }

  /* ---------- API ---------- */
  function api(action, payload) {
    if (DEMO) return DemoApi.call(action, payload || {});
    var body = Object.assign({ action: action, idToken: Auth.token() }, payload || {});
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.error === 'auth') { Auth.signOut(); throw new Error('กรุณาลงชื่อเข้าใช้อีกครั้ง'); }
        if (!res || !res.ok) throw new Error((res && res.error) || 'เชื่อมต่อไม่สำเร็จ');
        return res.data;
      });
  }

  /* ---------- auth (Google Identity Services) ---------- */
  var Auth = {
    token: function () {
      try {
        var t = sessionStorage.getItem('pa_token'), exp = Number(sessionStorage.getItem('pa_exp') || 0);
        return t && Date.now() < exp ? t : null;
      } catch (e) { return null; }
    },
    save: function (cred) {
      try {
        var payload = JSON.parse(atob(cred.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        sessionStorage.setItem('pa_token', cred);
        sessionStorage.setItem('pa_exp', String(payload.exp * 1000 - 60000));
      } catch (e) { /* storage may be blocked */ }
    },
    signOut: function () {
      try { sessionStorage.removeItem('pa_token'); sessionStorage.removeItem('pa_exp'); } catch (e) {}
      if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
      showLogin();
    },
    start: function () {
      if (DEMO || Auth.token()) return boot();
      showLogin();
    }
  };

  function showLogin(msg) {
    $('app').hidden = true; $('login').hidden = false;
    $('login-error').textContent = msg || '';
    if (!CFG.GOOGLE_CLIENT_ID) { $('login-error').textContent = 'ยังไม่ได้ใส่ GOOGLE_CLIENT_ID ใน config.js'; return; }
    function render() {
      google.accounts.id.initialize({
        client_id: CFG.GOOGLE_CLIENT_ID, auto_select: true,
        callback: function (r) { Auth.save(r.credential); boot(); }
      });
      google.accounts.id.renderButton($('gsi-button'), { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'th' });
      google.accounts.id.prompt();
    }
    if (window.google && google.accounts) return render();
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = render;
    document.head.appendChild(s);
  }

  /* ---------- boot ---------- */
  function boot() {
    $('login').hidden = true; $('app').hidden = false;
    $('demo-banner').hidden = !DEMO;
    renderLoading('กำลังเปิด Portal…');
    progress(true);
    api('init').then(function (d) {
      state.user = d.user; state.years = d.years; state.companies = d.companies;
      state.year = d.defaultYear; state.company = d.companies[0] || null;
      $('year-banner').hidden = !d.yearNote;
      $('year-banner').textContent = d.yearNote || '';
      state.menu = 'dashboard';
      renderShell();
      return loadDashboard();
    }).catch(function (e) {
      progress(false);
      if (!Auth.token() && !DEMO) return showLogin(e.message);
      $('view').innerHTML = '<div class="empty enter">' + esc(e.message) + '</div>';
    });
  }

  function renderShell() {
    var ys = $('year-select');
    ys.innerHTML = state.years.map(function (y) { return '<option value="' + esc(y) + '">' + esc(y) + '</option>'; }).join('');
    ys.value = state.year;
    $('user-chip').textContent = state.user ? state.user.email + (state.user.isOwner ? ' · เจ้าของระบบ' : '') : '';
    $('sign-out').hidden = DEMO;
    renderNav();
  }

  function renderNav() {
    var owner = state.user && state.user.isOwner;
    $('nav').innerHTML = MENUS.filter(function (m) { return !m.ownerOnly || owner; }).map(function (m) {
      if (m.section) return '<div class="section">' + esc(m.section) + '</div>';
      return '<button class="nav-item' + (state.menu === m.id ? ' active' : '') + '" data-menu="' + m.id + '">' +
        '<span class="glyph" style="background:' + m.color + '">' + esc(m.glyph) + '</span><span>' + esc(m.label) + '</span>' +
        (m.soon ? '<span class="soon">เร็วๆ นี้</span>' : '') + '</button>';
    }).join('');
  }

  function renderLoading(msg) {
    $('view').innerHTML = '<div class="loading-box"><div class="spinner"></div><span>' + esc(msg) + '</span></div>';
  }

  /* ---------- list (รายชื่อหลัก / สลักหลัง) ---------- */
  function loadList() {
    if (!state.company) { progress(false); return renderList(); }
    state.loading = true;
    renderLoading('กำลังโหลดข้อมูลปี ' + state.year + '…');
    progress(true);
    return api('list', { year: state.year, company: state.company, type: state.menu })
      .then(function (rows) { state.rows = rows; state.loading = false; progress(false); renderList(); })
      .catch(function (e) { state.loading = false; progress(false); $('view').innerHTML = '<div class="empty enter">' + esc(e.message) + '</div>'; });
  }

  function chip(status) {
    var cls = status === 'จ่ายครบ' ? 'green' : status === 'จ่ายเกิน' ? 'blue' : status === 'จ่ายไม่ครบ' ? 'orange' : '';
    return status ? '<span class="chip ' + cls + '">' + esc(status) + '</span>' : '';
  }

  function cellHtml(c, r) {
    var v = r[c.key];
    if (c.key === 'payStatus') return chip(v);
    if (c.type === 'yn') return v ? '<span class="yes">Y</span>' : '<span class="dim">—</span>';
    if (c.type === 'date') return esc(fmtDate(v));
    if (isNumType(c)) return esc(fmtNum(v));
    return esc(v);
  }

  function renderList() {
    var isMain = state.menu === 'main';
    var view = S.VIEWS.filter(function (v) { return v.id === state.view; })[0] || S.VIEWS[0];
    var cols = view.keys.map(function (k) { return COL[k]; });
    var q = state.q.trim();
    var rows = state.rows.filter(function (r) { return !q || String(r.school || '').indexOf(q) >= 0; });
    var sum = function (k) { return state.rows.reduce(function (a, r) { return a + num(r[k]); }, 0); };
    var unpaid = state.rows.filter(function (r) { return r.payStatus === 'จ่ายไม่ครบ'; }).length;
    var admin = isAdmin();

    var html = '<div class="page-head enter"><div class="titles">' +
      '<span class="eyebrow">ปี ' + esc(state.year) + '</span>' +
      '<h1>' + (isMain ? 'รายชื่อหลัก' : 'สลักหลัง') + '</h1>' +
      '<span class="subtitle">' + (isMain ? 'รายชื่อโรงเรียนที่ส่งให้บริษัทรับประกัน แยกแท็บตามบริษัท' : 'รายชื่อเพิ่มเติมหลังออกกรมธรรม์หลัก แยกแท็บตามบริษัท') + '</span></div>' +
      '<div class="head-actions"><input id="search" class="search" type="text" placeholder="ค้นหาโรงเรียน" aria-label="ค้นหาโรงเรียน" value="' + esc(state.q) + '">' +
      (admin ? '<button class="btn" data-act="new">+ เพิ่มโรงเรียน</button>' : '') + '</div></div>';

    html += '<div class="toolbar enter"><div class="tabs-row"><div class="segmented" role="tablist" aria-label="บริษัทประกัน">' +
      state.companies.map(function (c) {
        return '<button role="tab" data-company="' + esc(c) + '" class="' + (c === state.company ? 'active' : '') + '">' + esc(c) + '</button>';
      }).join('') + '</div>' + (admin ? '<button class="add-tab" data-act="addCompany">+ เพิ่มบริษัท</button>' : '') + '</div>' +
      '<div class="views" role="tablist" aria-label="มุมมองคอลัมน์">' + S.VIEWS.map(function (v) {
        return '<button role="tab" data-view="' + v.id + '" class="' + (v.id === view.id ? 'active' : '') + '">' + esc(v.label) + '</button>';
      }).join('') + '</div></div>';

    html += '<div class="stats enter">' +
      stat('โรงเรียน', fmtNum(state.rows.length) || '0') +
      stat('นักเรียน + ครู', fmtNum(sum('st') + sum('tc')) || '0') +
      stat('ยอดต้องชำระรวม (บาท)', fmtNum(sum('due')) || '0') +
      stat('ได้รับแล้ว (บาท)', fmtNum(sum('paid')) || '0') +
      stat('ยังจ่ายไม่ครบ', String(unpaid), unpaid > 0) + '</div>';

    if (!rows.length) {
      html += '<div class="empty enter">' + (q ? 'ไม่พบโรงเรียนที่ค้นหา' : 'ยังไม่มีรายชื่อในแท็บนี้') + '</div>';
    } else {
      var leftNo = 0, leftSchool = 64;
      html += '<div class="table-box enter"><table class="t"><thead><tr>' + cols.map(function (c) {
        var sticky = c.key === 'no' ? ' sticky-col" style="left:' + leftNo + 'px;min-width:64px' : c.key === 'school' ? ' sticky-col" style="left:' + leftSchool + 'px;min-width:240px' : '';
        return '<th scope="col" class="' + (isNumType(c) ? 'num' : '') + sticky + '">' + esc(c.label) + '</th>';
      }).join('') + '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr data-id="' + esc(r.id) + '">' + cols.map(function (c) {
          if (c.key === 'school') return '<th scope="row" class="sticky-col school" style="left:' + leftSchool + 'px" title="' + esc(r.school) + '">' + esc(r.school) + '</th>';
          var cls = (isNumType(c) ? 'num ' : '') + (c.type === 'calc' ? 'calc ' : '') + (c.key === 'no' ? 'sticky-col' : '') + (c.type === 'text' ? 'txt' : '');
          var st = c.key === 'no' ? ' style="left:' + leftNo + 'px;color:#6e6e73"' : '';
          var tip = c.type === 'text' && r[c.key] ? ' title="' + esc(r[c.key]) + '"' : '';
          return '<td class="' + cls + '"' + st + tip + '>' + cellHtml(c, r) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody><tfoot><tr>' + cols.map(function (c, i) {
        if (i === 0) return '<td class="sticky-col" style="left:0">รวม</td>';
        if (c.key === 'school') return '<td class="sticky-col" style="left:' + leftSchool + 'px">' + rows.length + ' โรงเรียน</td>';
        if (c.type === 'money' || (c.type === 'calc' && c.key !== 'payStatus') || c.key === 'st' || c.key === 'tc' || c.key === 'stBook' || c.key === 'tcBook') {
          return '<td class="num">' + esc(fmtNum(rows.reduce(function (a, r) { return a + num(r[c.key]); }, 0))) + '</td>';
        }
        return '<td><br></td>';
      }).join('') + '</tr></tfoot></table></div>' +
      '<div class="foot-note">ช่องพื้นสีฟ้าคือช่องที่ระบบคำนวณจากสูตร · กดที่แถวเพื่อดูหรือแก้ไขข้อมูลทั้งหมดของโรงเรียน</div>';
    }
    $('view').innerHTML = html;
  }

  function stat(k, v, warn) {
    return '<div class="stat"><span class="k">' + esc(k) + '</span><span class="v"' + (warn ? ' style="color:#a14e00"' : '') + '>' + esc(v) + '</span></div>';
  }


  /* ---------- dashboard ---------- */
  function loadDashboard() {
    renderLoading('กำลังสรุปภาพรวมปี ' + state.year + '…'); progress(true);
    return api('listAll', { year: state.year }).then(function (all) { progress(false); renderDashboard(all); })
      .catch(function (e) { progress(false); $('view').innerHTML = '<div class="empty enter">' + esc(e.message) + '</div>'; });
  }
  function renderDashboard(all) {
    var comps = Object.keys(all);
    var mains = [], per = [];
    comps.forEach(function (c) {
      var m = all[c].main || [], en = all[c].endorse || [];
      mains = mains.concat(m.map(function (r) { return Object.assign({ _company: c }, r); }));
      var sum = function (rows, k) { return rows.reduce(function (a, r) { return a + num(r[k]); }, 0); };
      per.push({ c: c, schools: m.length, people: sum(m, 'st') + sum(m, 'tc'), due: sum(m, 'due'), paid: sum(m, 'paid'),
        unpaid: m.filter(function (r) { return r.payStatus === 'จ่ายไม่ครบ'; }).length, endorse: en.length, endorseDue: sum(en, 'due') });
    });
    var tot = function (k) { return per.reduce(function (a, p) { return a + p[k]; }, 0); };
    var st = { 'จ่ายครบ': 0, 'จ่ายเกิน': 0, 'จ่ายไม่ครบ': 0 };
    mains.forEach(function (r) { if (st[r.payStatus] !== undefined) st[r.payStatus]++; });
    var n = mains.length || 1;
    var agree = mains.filter(function (r) { return r.agreement; }).length;
    var cover = mains.filter(function (r) { return r.coverNote; }).length;
    var sent = mains.filter(function (r) { return r.stListOut; }).length;
    var follow = mains.filter(function (r) { return r.payStatus === 'จ่ายไม่ครบ' || !r.agreement; }).slice(0, 12);
    var bar = function (label, count, color) {
      return '<div class="dash-bar"><div class="dash-bar-top"><span>' + esc(label) + '</span><b>' + count + ' โรงเรียน</b></div>' +
        '<div class="track"><div class="fill" style="width:' + (count / n * 100).toFixed(1) + '%;background:' + color + '"></div></div></div>';
    };
    var html = '<div class="page-head enter"><div class="titles"><span class="eyebrow">ปี ' + esc(state.year) + '</span><h1>Dashboard</h1>' +
      '<span class="subtitle">ภาพรวมทุกบริษัท จากรายชื่อหลักและสลักหลัง</span></div></div>';
    html += '<div class="stats enter">' + stat('โรงเรียนทั้งหมด', fmtNum(tot('schools')) || '0') + stat('นักเรียน + ครู', fmtNum(tot('people')) || '0') +
      stat('ยอดต้องชำระรวม (บาท)', fmtNum(tot('due')) || '0') + stat('ได้รับแล้ว (บาท)', fmtNum(tot('paid')) || '0') +
      stat('ยังจ่ายไม่ครบ', String(tot('unpaid')), tot('unpaid') > 0) + '</div>';
    html += '<div class="dash-grid enter"><section class="card"><h2>สถานะการจ่ายเบี้ย</h2>' + bar('จ่ายครบ', st['จ่ายครบ'], '#30a46c') +
      bar('จ่ายเกิน', st['จ่ายเกิน'], '#0071e3') + bar('จ่ายไม่ครบ', st['จ่ายไม่ครบ'], '#c25e00') + '</section>' +
      '<section class="card"><h2>ความคืบหน้าเอกสาร</h2>' + bar('มีหนังสือตกลงทำประกันแล้ว', agree, '#5e5ce6') + bar('มี Cover Note แล้ว', cover, '#5e5ce6') +
      bar('ส่งรายชื่อนักเรียนเข้าบริษัทแล้ว', sent, '#5e5ce6') + '</section></div>';
    html += '<section class="enter"><h2 class="sec-title">สรุปรายบริษัท</h2><div class="table-box" style="max-height:none;min-height:0"><table class="t"><thead><tr>' +
      '<th scope="col" style="width:16%">บริษัท</th><th scope="col" class="num" style="width:10%">โรงเรียน</th><th scope="col" class="num" style="width:13%">นักเรียน + ครู</th>' +
      '<th scope="col" class="num" style="width:15%">ยอดต้องชำระ</th><th scope="col" class="num" style="width:15%">ได้รับแล้ว</th><th scope="col" class="num" style="width:11%">จ่ายไม่ครบ</th>' +
      '<th scope="col" class="num" style="width:10%">สลักหลัง</th><th scope="col" class="num" style="width:10%">ยอดสลักหลัง</th></tr></thead><tbody>' +
      per.map(function (p) {
        return '<tr data-goto-company="' + esc(p.c) + '"><th scope="row">' + esc(p.c) + '</th><td class="num">' + fmtNum(p.schools) + '</td><td class="num">' + fmtNum(p.people) +
          '</td><td class="num">' + fmtNum(p.due) + '</td><td class="num">' + fmtNum(p.paid) + '</td><td class="num">' + (p.unpaid || '-') + '</td><td class="num">' + fmtNum(p.endorse) + '</td><td class="num">' + fmtNum(p.endorseDue) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    html += '<section class="enter"><h2 class="sec-title">ต้องติดตาม</h2>' + (follow.length ? '<div class="table-box" style="max-height:none;min-height:0"><table class="t"><thead><tr>' +
      '<th scope="col" style="width:40%">โรงเรียน</th><th scope="col" style="width:14%">บริษัท</th><th scope="col" style="width:22%">เรื่อง</th><th scope="col" class="num" style="width:24%">ยอดคงค้าง (บาท)</th></tr></thead><tbody>' +
      follow.map(function (r) {
        var why = r.payStatus === 'จ่ายไม่ครบ' ? chip('จ่ายไม่ครบ') : '<span class="chip">ยังไม่มีหนังสือตกลง</span>';
        return '<tr data-goto-company="' + esc(r._company) + '"><th scope="row">' + esc(r.school) + '</th><td>' + esc(r._company) + '</td><td>' + why + '</td><td class="num">' + fmtNum(r.outstanding) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">ไม่มีโรงเรียนที่ต้องติดตาม</div>') + '</section>';
    $('view').innerHTML = html;
  }

  /* ---------- edit panel ---------- */
  function openPanel(row) {
    state.editing = row ? row.id : null;
    state.draft = Object.assign({}, row || { school: '' });
    renderPanel();
    $('panel').classList.add('open'); $('panel').setAttribute('aria-hidden', 'false');
    $('scrim').hidden = false; requestAnimationFrame(function () { $('scrim').classList.add('on'); });
    setTimeout(function () { var f = $('panel').querySelector('input,select'); if (f) f.focus(); }, 350);
  }
  function closePanel() {
    $('panel').classList.remove('open'); $('panel').setAttribute('aria-hidden', 'true');
    $('scrim').classList.remove('on'); setTimeout(function () { $('scrim').hidden = true; }, 300);
  }

  function inputFor(c, v, readOnly) {
    var id = 'f-' + c.key, dis = readOnly ? ' disabled' : '';
    if (c.type === 'calc') return '<div class="calc-val" id="' + id + '">' + (c.key === 'payStatus' ? chip(v) : esc(fmtNum(v) || '-')) + '</div>';
    if (c.type === 'yn') {
      return '<div class="seg-yn" role="group" aria-label="' + esc(c.label) + '">' +
        '<button type="button" data-yn="' + c.key + '" data-v="Y" class="' + (v ? 'active' : '') + '"' + dis + '>มีแล้ว (Y)</button>' +
        '<button type="button" data-yn="' + c.key + '" data-v="" class="' + (!v ? 'active' : '') + '"' + dis + '>ยังไม่มี</button></div>';
    }
    if (c.type === 'date') return '<input id="' + id + '" data-key="' + c.key + '" type="date" value="' + esc(v || '') + '"' + dis + '>';
    if (c.type === 'int' || c.type === 'money') return '<input id="' + id + '" data-key="' + c.key + '" type="number" inputmode="decimal" step="any" value="' + esc(v === null || v === undefined ? '' : v) + '"' + dis + '>';
    if (c.key === 'sendStatus') {
      return '<input id="' + id + '" data-key="' + c.key + '" type="text" list="send-options" value="' + esc(v || '') + '"' + dis + '>' +
        '<datalist id="send-options">' + S.SEND_STATUS_OPTIONS.map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>';
    }
    return '<input id="' + id + '" data-key="' + c.key + '" type="text" value="' + esc(v || '') + '"' + dis + '>';
  }

  function renderPanel(historyHtml) {
    var d = compute(state.draft), admin = isAdmin(), isNew = !state.editing;
    var body = historyHtml || S.GROUPS.map(function (g) {
      var cs = S.COLUMNS.filter(function (c) { return c.group === g && c.type !== 'sys' && c.key !== 'no'; });
      if (!cs.length) return '';
      return '<div class="group"><h3>' + esc(g) + '</h3><div class="grid2">' + cs.map(function (c) {
        return '<label class="field' + (c.key === 'school' ? ' wide' : '') + '"><span class="label">' + esc(c.label) + (c.type === 'calc' ? ' · สูตร' : '') + '</span>' +
          inputFor(c, d[c.key], !admin) + '</label>';
      }).join('') + '</div></div>';
    }).join('');
    $('panel').innerHTML =
      '<div class="panel-head"><div><span class="eyebrow">' + esc(state.company) + ' · ' + (state.menu === 'main' ? 'รายชื่อหลัก' : 'สลักหลัง') + ' · ปี ' + esc(state.year) + '</span>' +
      '<h2 id="panel-title">' + (historyHtml ? 'ประวัติการแก้ไข' : (isNew ? 'เพิ่มโรงเรียน' : esc(d.school))) + '</h2></div>' +
      '<button class="icon-btn" data-act="close" aria-label="ปิด"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="panel-body">' + body + '</div>' +
      '<div class="panel-foot">' +
      (historyHtml ? '<button class="btn secondary small" data-act="back">‹ กลับไปข้อมูล</button>' :
        ((!isNew && admin) ? '<button class="btn secondary small" data-act="history">ประวัติการแก้ไข</button>' : '') +
        '<button class="btn secondary small" data-act="close">ยกเลิก</button>' +
        (admin ? '<button class="btn small" data-act="save">บันทึก</button>' : '')) + '</div>';
  }

  function refreshCalc() {
    var d = compute(state.draft);
    S.COLUMNS.forEach(function (c) {
      if (c.type !== 'calc') return;
      var el = $('f-' + c.key);
      if (el) el.innerHTML = c.key === 'payStatus' ? chip(d[c.key]) : esc(fmtNum(d[c.key]) || '-');
    });
  }

  function save() {
    var d = state.draft;
    if (!String(d.school || '').trim()) { toast('กรุณากรอกชื่อโรงเรียน'); return; }
    var values = {};
    S.COLUMNS.forEach(function (c) { if (c.type !== 'calc' && c.type !== 'sys' && c.key !== 'no') values[c.key] = d[c.key] === undefined ? '' : d[c.key]; });
    var btn = $('panel').querySelector('[data-act=save]');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> กำลังบันทึก'; }
    progress(true);
    api('save', { year: state.year, company: state.company, type: state.menu, id: state.editing, values: values }).then(function (row) {
      progress(false);
      var i = state.rows.findIndex(function (r) { return r.id === row.id; });
      if (i >= 0) state.rows[i] = row; else state.rows.push(row);
      closePanel(); renderList(); toast('บันทึกแล้ว');
    }).catch(function (e) { progress(false); toast(e.message); if (btn) { btn.disabled = false; btn.textContent = 'บันทึก'; } });
  }

  function showHistory() {
    renderPanel('<div class="loading-box"><div class="spinner"></div><span>กำลังโหลดประวัติ…</span></div>');
    api('history', { id: state.editing }).then(function (items) {
      var h = items.length ? items.map(function (it) {
        return '<div class="history-item"><span><b>' + esc(it.column) + '</b>: ' + esc(it.oldValue || '—') + ' → ' + esc(it.newValue || '—') + '</span>' +
          '<span class="meta">' + esc(it.at) + ' · ' + esc(it.by) + '</span></div>';
      }).join('') : '<div class="empty" style="margin-top:16px">ยังไม่มีการแก้ไข</div>';
      renderPanel(h);
    }).catch(function (e) { renderPanel('<div class="empty">' + esc(e.message) + '</div>'); });
  }

  /* ---------- users (owner only) ---------- */
  function loadUsers() {
    renderLoading('กำลังโหลดรายชื่อผู้ใช้…'); progress(true);
    api('users').then(function (u) { state.users = u; progress(false); renderUsers(); })
      .catch(function (e) { progress(false); $('view').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function renderUsers() {
    $('view').innerHTML = '<div class="page-head enter"><div class="titles"><span class="eyebrow">ตั้งค่า</span><h1>ผู้ใช้และสิทธิ์</h1>' +
      '<span class="subtitle">เพิ่ม Gmail ของทีมงานเพื่อให้เข้า Portal ได้ เฉพาะเจ้าของระบบที่เห็นหน้านี้</span></div></div>' +
      '<form id="user-form" class="stats enter" style="align-items:end">' +
      '<label class="field"><span class="label">Gmail</span><input type="email" name="email" required placeholder="name@gmail.com"></label>' +
      '<label class="field"><span class="label">ชื่อ</span><input type="text" name="name" placeholder="เช่น พี่กาน"></label>' +
      '<label class="field"><span class="label">บทบาท</span><select name="role"><option value="admin">แอดมิน (แก้ไขได้)</option><option value="viewer">ดูอย่างเดียว</option></select></label>' +
      '<button class="btn" type="submit">+ เพิ่มผู้ใช้</button></form>' +
      '<div class="table-box enter" style="max-height:none"><table class="t"><thead><tr>' +
      '<th scope="col" style="width:30%">Gmail</th><th scope="col" style="width:20%">ชื่อ</th><th scope="col" style="width:16%">บทบาท</th><th scope="col" style="width:14%">สถานะ</th><th scope="col" style="width:20%">จัดการ</th></tr></thead><tbody>' +
      state.users.map(function (u) {
        var on = u.status === 'ใช้งาน';
        return '<tr style="cursor:default"><th scope="row">' + esc(u.email) + '</th><td>' + esc(u.name) + '</td><td>' + (u.role === 'admin' ? 'แอดมิน' : 'ดูอย่างเดียว') + '</td>' +
          '<td><span class="chip ' + (on ? 'green' : '') + '">' + esc(u.status) + '</span></td>' +
          '<td><button class="btn secondary small" data-toggle-user="' + esc(u.email) + '">' + (on ? 'ปิดสิทธิ์' : 'เปิดสิทธิ์') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderSoon(m) {
    $('view').innerHTML = '<div class="page-head enter"><div class="titles"><span class="eyebrow">ปี ' + esc(state.year) + '</span><h1>' + esc(m.label) + '</h1></div></div>' +
      '<div class="empty enter">เมนูนี้กำลังจะทำต่อ ตอนนี้เริ่มจากเมนูรายชื่อหลักก่อน</div>';
  }

  function go(menu) {
    state.menu = menu; state.q = '';
    renderNav();
    var m = MENUS.filter(function (x) { return x.id === menu; })[0];
    document.querySelector('.sidebar').classList.remove('open');
    if (menu === 'users') return loadUsers();
    if (menu === 'dashboard') return loadDashboard();
    if (m && m.soon) return renderSoon(m);
    loadList();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, tr[data-id], tr[data-goto-company]');
    if (t && t.dataset.gotoCompany) { state.company = t.dataset.gotoCompany; return go('main'); }
    if (!t) return;
    if (t.dataset.menu) return go(t.dataset.menu);
    if (t.dataset.company) { state.company = t.dataset.company; return loadList(); }
    if (t.dataset.view) { state.view = t.dataset.view; return renderList(); }
    if (t.matches('tr[data-id]')) { var row = state.rows.filter(function (r) { return r.id === t.dataset.id; })[0]; if (row) openPanel(row); return; }
    if (t.dataset.yn) {
      if (!isAdmin()) return;
      state.draft[t.dataset.yn] = t.dataset.v;
      t.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === t); });
      return;
    }
    if (t.dataset.toggleUser) {
      progress(true);
      return api('toggleUser', { email: t.dataset.toggleUser }).then(function (u) { state.users = u; progress(false); renderUsers(); })
        .catch(function (err) { progress(false); toast(err.message); });
    }
    switch (t.dataset.act) {
      case 'new': return openPanel(null);
      case 'close': return closePanel();
      case 'save': return save();
      case 'history': return showHistory();
      case 'back': return renderPanel();
      case 'addCompany':
        var name = (prompt('ชื่อบริษัทใหม่ (ใช้เป็นชื่อแท็บ)') || '').trim();
        if (!name) return;
        progress(true);
        return api('addCompany', { name: name }).then(function (cs) {
          state.companies = cs; state.company = name; progress(false); loadList(); toast('เพิ่มแท็บ ' + name + ' แล้ว');
        }).catch(function (err) { progress(false); toast(err.message); });
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'search') { state.q = e.target.value; var pos = e.target.selectionStart; renderList(); var s = $('search'); s.focus(); s.setSelectionRange(pos, pos); return; }
    var k = e.target.dataset && e.target.dataset.key;
    if (k && state.draft) { var c = COL[k]; state.draft[k] = (c.type === 'int' || c.type === 'money') ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value; refreshCalc(); }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'user-form') return;
    e.preventDefault();
    var f = new FormData(e.target); progress(true);
    api('addUser', { email: f.get('email'), name: f.get('name'), role: f.get('role') }).then(function (u) {
      state.users = u; progress(false); renderUsers(); toast('เพิ่มผู้ใช้แล้ว');
    }).catch(function (err) { progress(false); toast(err.message); });
  });
  $('year-select').addEventListener('change', function (e) { state.year = e.target.value; $('year-banner').hidden = true; go(state.menu === 'users' ? 'dashboard' : state.menu); });
  $('scrim').addEventListener('click', closePanel);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('panel').classList.contains('open')) closePanel(); });
  $('sign-out').addEventListener('click', function () { Auth.signOut(); });
  $('menu-toggle').addEventListener('click', function () {
    var sb = document.querySelector('.sidebar'), open = sb.classList.toggle('open');
    this.setAttribute('aria-expanded', String(open));
  });

  /* ---------- demo backend (no API_URL) ---------- */
  var DemoApi = {
    db: null, history: [],
    load: function () {
      if (this.db) return;
      var src = window.PA_DEMO || { companies: ['VIRIYAH'], data: {} };
      this.db = JSON.parse(JSON.stringify(src));
    },
    call: function (action, p) {
      var self = this; this.load();
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try { resolve(self[action](p)); } catch (e) { reject(e); }
        }, 450);
      });
    },
    init: function () {
      var years = Object.keys(this.db.data).sort();
      var cur = String(new Date().getFullYear());
      var def = years.indexOf(cur) >= 0 ? cur : years.reduce(function (b, y) { return Math.abs(y - cur) < Math.abs(b - cur) ? y : b; }, years[0]);
      return { user: { email: 'demo@example.com', role: 'admin', isOwner: true }, years: years, companies: this.db.companies, defaultYear: def,
        yearNote: def !== cur ? 'ยังไม่มีโฟลเดอร์ปี ' + cur + ' กำลังแสดงปี ' + def : '' };
    },
    sheet: function (p) {
      var y = this.db.data[p.year] = this.db.data[p.year] || {};
      var c = y[p.company] = y[p.company] || { main: [], endorse: [] };
      return c[p.type] = c[p.type] || [];
    },
    listAll: function (p) {
      var self = this, out = {};
      this.db.companies.forEach(function (c) { out[c] = { main: self.list({ year: p.year, company: c, type: 'main' }), endorse: self.list({ year: p.year, company: c, type: 'endorse' }) }; });
      return out;
    },
    list: function (p) { return this.sheet(p).map(function (r, i) { var o = compute(r); o.no = i + 1; return o; }); },
    save: function (p) {
      var rows = this.sheet(p), row = p.id ? rows.filter(function (r) { return r.id === p.id; })[0] : null, self = this;
      if (!row) { row = { id: 'R' + Math.random().toString(16).slice(2, 12) }; rows.push(row); }
      Object.keys(p.values).forEach(function (k) {
        if (String(row[k] == null ? '' : row[k]) !== String(p.values[k])) {
          self.history.unshift({ id: row.id, column: COL[k].label, oldValue: row[k] == null ? '' : String(row[k]), newValue: String(p.values[k]), at: new Date().toLocaleString('th-TH'), by: 'demo@example.com' });
        }
        row[k] = p.values[k];
      });
      var o = compute(row); o.no = rows.indexOf(row) + 1; return o;
    },
    history: function (p) { return this.history.filter(function (h) { return h.id === p.id; }); },
    addCompany: function (p) { if (this.db.companies.indexOf(p.name) < 0) this.db.companies.push(p.name); return this.db.companies; },
    users: function () { return this.db.users || (this.db.users = [{ email: 'kan@example.com', name: 'พี่กาน', role: 'admin', status: 'ใช้งาน' }, { email: 'fon@example.com', name: 'พี่ฝน', role: 'admin', status: 'ใช้งาน' }]); },
    addUser: function (p) { this.users().push({ email: p.email, name: p.name, role: p.role, status: 'ใช้งาน' }); return this.db.users; },
    toggleUser: function (p) { this.users().forEach(function (u) { if (u.email === p.email) u.status = u.status === 'ใช้งาน' ? 'ปิด' : 'ใช้งาน'; }); return this.db.users; }
  };

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  Auth.start();
})();
