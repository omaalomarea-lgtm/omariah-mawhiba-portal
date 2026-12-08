/* ══════════════════════════════════════════════════════════════════
   النواة المشتركة: البيانات، الوضعين (محاكاة محلية / سحابي)، أدوات عامة
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const S = window.STANDARDS;
  const CFG_KEY = 'mw.portal.config.v1';
  const VISITS_KEY = 'mw.portal.visits.v1';
  const ASSETS_KEY = 'mw.portal.assets.v1';

  // ─── فهرسة البيانات ─────────────────────────────────────────────
  const indicators = [];
  const byCode = {};
  S.standards.forEach(s => s.indicators.forEach(i => { i._std = s; indicators.push(i); byCode[i.code] = i; }));

  /** مواضع الشواهد القابلة للرفع لكل مؤشر: الملفات الوثائقية + بطاقات الإحالة الإلزامية */
  function slotsOf(ind) {
    const out = [];
    ind.files.forEach(f => { if (!f.visitDay) out.push({ kind: 'evidence', number: f.number, label: f.name, file: f }); });
    ind.referrals.forEach(r => { if (!r.optional) out.push({ kind: 'referral', number: r.fileSlot, label: 'بطاقة إحالة: ' + (r.label || ''), referral: r }); });
    return out.sort((a, b) => a.number - b.number);
  }
  const TOTAL_SLOTS = indicators.reduce((a, i) => a + slotsOf(i).length, 0);

  // ─── الإعدادات ─────────────────────────────────────────────────
  const defaults = {
    endpoint: '', adminToken: '', viewToken: '',
    approver: 'مدير المدرسة',
    school: {
      name: 'ابتدائية العمرية الأهلية (بنين)',
      city: 'سكاكا · منطقة الجوف',
      tagline: 'بيئة تعلّم تُثري الموهبة وتحتفي بالتميز',
      about: 'مدرسة ابتدائية أهلية للبنين ضمن مدارس العمرية الأهلية بسكاكا، تأسست عام 1421هـ تحت إشراف وزارة التعليم، وتتقدم بطلب الانضمام إلى فصول الشراكة مع مؤسسة «موهبة».',
      achievements: [
        { icon: 'award', title: 'جائزة التعليم للتميز', text: 'المدرسة الحائزة على جائزة التعليم للتميز.' },
        { icon: 'robot', title: 'فرق الروبوت', text: 'مشاركات وإنجازات لفرق الروبوت والبرمجة في المسابقات التعليمية.' },
        { icon: 'star', title: 'رعاية الموهوبين', text: 'برامج إثرائية وإنجازات للطلاب الموهوبين في المسابقات والأولمبيادات.' }
      ]
    }
  };
  function loadCfg() {
    try {
      // رابط إعداد لمرة واحدة: ‎#setup=…‎ يحفظ الرابط والرموز في هذا الجهاز ثم يُمسح من شريط العنوان
      const m = /[#&]setup=([A-Za-z0-9_\-]+)/.exec(location.hash);
      if (m) {
        try {
          const b = m[1].replace(/-/g, '+').replace(/_/g, '/');
          const json = decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))));
          const inc = JSON.parse(json), keep = {};
          ['endpoint', 'viewToken', 'adminToken', 'approver'].forEach(k => { if (typeof inc[k] === 'string' && inc[k]) keep[k] = inc[k]; });
          const prev = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
          localStorage.setItem(CFG_KEY, JSON.stringify(Object.assign(prev, keep)));
          window.MW_SETUP_DONE = Object.keys(keep);
        } catch (e) { console.warn('setup link', e); }
        history.replaceState(null, '', location.pathname + location.search);
      }
      const c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
      const out = deepMerge(structuredClone(defaults), c);
      // ربط مسبق من ملف محلي (assets/js/local-config.js) يملأ الحقول الفارغة فقط
      const lc = window.MW_LOCAL_CONFIG || {};
      ['endpoint', 'viewToken', 'adminToken'].forEach(k => { if (!out[k] && lc[k]) out[k] = lc[k]; });
      if (out.school && out.school.tagline === 'بيئة تعلّم تصنع الموهبة وتحتفي بالتميز') out.school.tagline = defaults.school.tagline;
      return out;
    }
    catch (e) { return structuredClone(defaults); }
  }
  function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) a[k] = deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }
  let cfg = loadCfg();
  function saveCfg(patch) { cfg = deepMerge(cfg, patch); localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); emit('config'); }
  function mode() { return cfg.endpoint && (cfg.adminToken || cfg.viewToken) ? 'cloud' : 'demo'; }
  function token(need) { return need === 'admin' ? cfg.adminToken : (cfg.viewToken || cfg.adminToken); }

  // ─── أحداث بسيطة ───────────────────────────────────────────────
  const listeners = {};
  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  function emit(ev, d) { (listeners[ev] || []).forEach(fn => { try { fn(d); } catch (e) { console.error(e); } }); }

  // ─── IndexedDB (وضع المحاكاة المحلية) ──────────────────────────
  let _db;
  function db() {
    if (_db) return _db;
    _db = new Promise((res, rej) => {
      const r = indexedDB.open('mawhiba-portal', 2);
      r.onupgradeneeded = () => { const d = r.result; ['evidence', 'blobs', 'filecache'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return _db;
  }
  async function idb(store, mode_, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, mode_); const st = tx.objectStore(store);
      const req = fn(st); tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
    });
  }

  // ─── السحابة ───────────────────────────────────────────────────
  async function cloudGet(params) {
    const u = new URL(cfg.endpoint);
    Object.entries(params).forEach(([k, v]) => v != null && u.searchParams.set(k, v));
    const r = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'خطأ من الخادم');
    return j;
  }
  async function cloudPost(body) {
    const r = await fetch(cfg.endpoint, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'خطأ من الخادم');
    return j.data;
  }

  // ─── واجهة البيانات الموحدة ────────────────────────────────────
  let evCache = null;
  async function listEvidence(force) {
    if (evCache && !force) return evCache;
    if (mode() === 'cloud') {
      const j = await cloudGet({ action: 'evidence', token: token('view') });
      evCache = j.data.map(e => ({ ...e, kind: e.kind === 'بطاقة إحالة' ? 'referral' : 'evidence' }));
    } else {
      const all = (await idb('evidence', 'readonly', st => st.getAll())) || [];
      evCache = all.filter(e => e.status === 'active');
    }
    return evCache;
  }

  async function upload(o) {
    // o: {indicator, fileNumber, kind, title, bytes(Uint8Array), pages, approvedBy, academicYear, notes, keywords}
    const ind = byCode[o.indicator];
    if (!ind) throw new Error('مؤشر غير معروف');
    let rec;
    if (mode() === 'cloud') {
      if (!cfg.adminToken) throw new Error('رمز الإدارة غير مضبوط في الإعدادات');
      const body = { action: 'upload', token: cfg.adminToken, indicator: o.indicator, fileNumber: o.fileNumber, kind: o.kind, title: o.title, mimeType: 'application/pdf', base64: bytesToB64(o.bytes), pages: o.pages, approvedBy: o.approvedBy, academicYear: o.academicYear, notes: o.notes || '', keywords: o.keywords || '' };
      // عند تزامن عدة رفعات قد يرد الخادم «مشغول» قبل أن يكتب شيئًا: نعيد المحاولة تلقائيًا
      let data;
      for (let k = 0; ; k++) {
        try { data = await cloudPost(body); break; }
        catch (e) { if (k >= 5 || !/مشغول/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 1500 * (k + 1))); }
      }
      rec = { id: data.id, fileId: data.fileId, url: data.url, fileName: data.name };
      cachePut(data.fileId, o.bytes);
    } else {
      const all = (await idb('evidence', 'readonly', st => st.getAll())) || [];
      for (const e of all) if (e.indicator === o.indicator && e.fileNumber === o.fileNumber && e.kind === o.kind && e.status === 'active') { e.status = 'superseded'; await idb('evidence', 'readwrite', st => st.put(e)); }
      const id = 'EV-' + o.indicator.replace('.', '-') + '-' + String(o.fileNumber).padStart(2, '0') + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      const now = new Date();
      const fileName = String(o.fileNumber).padStart(2, '0') + ' - ' + (o.kind === 'referral' ? '[إحالة] ' : '') + o.title + (o.academicYear === 'previous' ? ' - من العام الدراسي السابق' : '') + '.pdf';
      rec = { id, fileId: id, indicator: o.indicator, standard: ind.standard, fileNumber: o.fileNumber, kind: o.kind, title: o.title, fileName, uploadedAt: now.toISOString(), hijri: hijri(now), sizeKb: Math.round(o.bytes.length / 1024), pages: o.pages, approvedBy: o.approvedBy, academicYear: o.academicYear === 'previous' ? 'السابق' : 'الحالي', notes: o.notes || '', keywords: o.keywords || '', status: 'active' };
      await idb('blobs', 'readwrite', st => st.put({ id, bytes: o.bytes }));
      await idb('evidence', 'readwrite', st => st.put(rec));
    }
    evCache = null; emit('evidence');
    return rec;
  }

  async function archive(id) {
    if (mode() === 'cloud') await cloudPost({ action: 'archiveEvidence', token: cfg.adminToken, id });
    else { const e = await idb('evidence', 'readonly', st => st.get(id)); if (e) { e.status = 'superseded'; await idb('evidence', 'readwrite', st => st.put(e)); } }
    evCache = null; emit('evidence');
  }

  // ─── جلب ملفات الشواهد بسرعة: ذاكرة دائمة في المتصفح + تنزيل متوازٍ على أجزاء ───
  const fileCache = new Map(), inflight = new Map();
  function cachePut(fileId, bytes) { if (!fileId || !bytes) return; fileCache.set(fileId, bytes); idb('filecache', 'readwrite', st => st.put({ id: fileId, bytes, at: Date.now() })).catch(() => { }); }
  async function cacheGet(fileId) { try { const r = await idb('filecache', 'readonly', st => st.get(fileId)); return r && r.bytes; } catch (e) { return null; } }
  async function cloudFile(ev, onProgress) {
    const kb = Number(ev.sizeKb) || 0, parts = Math.max(1, Math.min(8, Math.ceil(kb / 600)));
    let done = 0; onProgress && onProgress(0);
    const chunks = await Promise.all(Array.from({ length: parts }, (_, i) =>
      cloudGet({ action: 'file', id: ev.fileId, part: i, parts, token: token('view') }).then(j => { done++; onProgress && onProgress(done / parts); return j.data; })));
    if (chunks[0].parts && chunks[0].parts !== parts) throw new Error('استجابة غير متوقعة من الخادم');
    const arrs = chunks.map(c => b64ToBytes(c.base64)); const out = new Uint8Array(arrs.reduce((a, b) => a + b.length, 0)); let p = 0; arrs.forEach(a => { out.set(a, p); p += a.length; });
    return out;
  }
  async function fileBytes(ev, onProgress) {
    const key = ev.fileId || ev.id;
    if (fileCache.has(key)) return fileCache.get(key);
    if (inflight.has(key)) return inflight.get(key);
    const job = (async () => {
      let bytes;
      if (mode() === 'cloud') { bytes = await cacheGet(key); if (!bytes) { bytes = await cloudFile(ev, onProgress); cachePut(key, bytes); } }
      else { const b = await idb('blobs', 'readonly', st => st.get(ev.id)); bytes = b && b.bytes; }
      if (!bytes) throw new Error('تعذر تحميل الملف');
      fileCache.set(key, bytes); return bytes;
    })();
    inflight.set(key, job);
    try { return await job; } finally { inflight.delete(key); }
  }
  // تحميل مسبق في الخلفية (بحد أقصى 2 بالتوازي) حتى تُفتح الشواهد فورًا
  async function prefetch(list, onProgress) {
    const todo = list.filter(e => e.fileId && !fileCache.has(e.fileId)); let i = 0, n = 0;
    const worker = async () => { while (i < todo.length) { const e = todo[i++]; try { if (!(await cacheGet(e.fileId))) await fileBytes(e); } catch (x) { } n++; onProgress && onProgress(n, todo.length); } };
    await Promise.all([worker(), worker()]);
  }
  async function deleteEvidence(id) {
    if (mode() === 'cloud') await cloudPost({ action: 'deleteEvidence', token: cfg.adminToken, id });
    else { const e = await idb('evidence', 'readonly', st => st.get(id)); if (e) { e.status = 'deleted'; await idb('evidence', 'readwrite', st => st.put(e)); } }
    evCache = null; emit('evidence');
  }

  // ─── الزيارات الصفية ───────────────────────────────────────────
  async function getVisits() {
    const base = S.classroomVisits.teachers.map(t => ({ ...t, status: 'جاهز', selectedClass: '', selectedPeriod: '', visited: 'لا', notes: '' }));
    if (mode() === 'cloud') {
      try {
        const j = await cloudGet({ action: 'visits', token: token('view') });
        const m = {}; j.data.forEach(r => m[r['المعرّف']] = r);
        return base.map(t => { const r = m[t.id]; return r ? { ...t, status: r['حالة الجاهزية'], selectedClass: r['الفصل المختار'], selectedPeriod: String(r['الحصة المختارة'] || ''), visited: r['تمت الزيارة'], notes: r['ملاحظات اللجنة'] } : t; });
      } catch (e) { console.warn(e); }
    }
    const saved = JSON.parse(localStorage.getItem(VISITS_KEY) || '{}');
    return base.map(t => ({ ...t, ...(saved[t.id] || {}) }));
  }
  async function updateVisit(id, fields) {
    const saved = JSON.parse(localStorage.getItem(VISITS_KEY) || '{}');
    saved[id] = { ...(saved[id] || {}), ...fields };
    localStorage.setItem(VISITS_KEY, JSON.stringify(saved));
    if (mode() === 'cloud' && cfg.adminToken) { try { await cloudPost({ action: 'updateVisit', token: cfg.adminToken, id, fields }); } catch (e) { toast('تعذر حفظ الزيارة في السحابة', e.message, 'warn'); } }
  }

  // ─── حساب الجاهزية ─────────────────────────────────────────────
  // الجاهزية حسب النموذج الحالي: كل مؤشر يُعدّ مكتملًا متى اعتُمد له شاهد واحد على الأقل
  // (الشواهد تُستورد من ملف المعيار وتُسكَّن على مؤشراتها حسب الفهرس، لا على مواضع الملفات القديمة)
  function computeProgress(evs) {
    const done = new Set(evs.map(e => e.indicator + '#' + e.kind + '#' + e.fileNumber));
    const inds = {}; const stds = {}; let overall = 0, withEv = 0, pages = 0;
    S.standards.forEach(s => {
      let sum = 0;
      s.indicators.forEach(i => {
        const mine = evs.filter(e => e.indicator === i.code); const pg = mine.reduce((t, e) => t + (+e.pages || 0), 0);
        const pct = mine.length ? 100 : 0;
        inds[i.code] = { done: mine.length, total: mine.length || 1, pages: pg, percent: pct }; sum += pct; if (mine.length) withEv++; pages += pg;
      });
      stds[s.number] = sum / s.indicators.length;
      overall += s.weight * stds[s.number] / 100;
    });
    return { indicators: inds, standards: stds, overall, doneSlots: evs.length, evidenceCount: evs.length, evidencePages: pages, indicatorsWithEvidence: withEv, totalSlots: TOTAL_SLOTS, isDone: (code, kind, n) => done.has(code + '#' + kind + '#' + n) };
  }

  async function ping() {
    if (!cfg.endpoint) throw new Error('لم يُضبط رابط المحرك');
    const u = new URL(cfg.endpoint); u.searchParams.set('action', 'ping');
    const r = await fetch(u.toString()); const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'فشل الاتصال');
    if (cfg.viewToken || cfg.adminToken) await cloudGet({ action: 'summary', token: token('view') });
    return j;
  }

  // ─── أصول الختم والتوقيع المحفوظة محليًا ───────────────────────
  const SEAL_KEY = 'mw.seal.cloud';
  function cloudSeal() { try { return JSON.parse(localStorage.getItem(SEAL_KEY) || '{}'); } catch (e) { return {}; } }
  function getAssets() {
    const a = JSON.parse(localStorage.getItem(ASSETS_KEY) || '{}'), c = cloudSeal(), B = window.BRAND || {};
    return { stamp: a.stamp || c.stamp || B.stamp, signature: a.signature || c.signature || B.signature, custom: !!(a.stamp || a.signature) };
  }
  // الختم والتوقيع الرسميان محفوظان في السحابة ولا يُجلبان إلا برمز الإدارة.
  // إن كانت السحابة فارغة وهذا الجهاز يملك النسخة المحلية الخاصة (brand-seal.js) تُرفع إليها مرة واحدة.
  async function syncSeal() {
    if (mode() !== 'cloud' || !cfg.adminToken) return;
    try {
      const r = await cloudPost({ action: 'getSeal', token: cfg.adminToken });
      if (r && r.stamp) { localStorage.setItem(SEAL_KEY, JSON.stringify({ stamp: r.stamp, signature: r.signature || '' })); emit('assets'); return; }
      const B = window.BRAND || {};
      if (B.stamp && B.signature) await cloudPost({ action: 'saveSeal', token: cfg.adminToken, stamp: B.stamp, signature: B.signature });
    } catch (e) { console.warn('seal sync', e); }
  }
  function saveAssets(p) {
    const a = JSON.parse(localStorage.getItem(ASSETS_KEY) || '{}');
    Object.assign(a, p);
    try { localStorage.setItem(ASSETS_KEY, JSON.stringify(a)); } catch (e) { toast('الصورة كبيرة على التخزين المحلي', 'استخدم صورة أصغر حجمًا', 'warn'); }
  }

  // ─── أدوات عامة ────────────────────────────────────────────────
  function hijri(d, opts) {
    try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', opts || { day: 'numeric', month: 'long', year: 'numeric' }).format(d); }
    catch (e) { return d.toLocaleDateString('ar'); }
  }
  function hijriNum(d) {
    try {
      const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d);
      const g = t => (p.find(x => x.type === t) || {}).value; return `${g('year')}/${g('month')}/${g('day')}`;
    } catch (e) { return ''; }
  }
  function greg(d) { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); }
  /** يحوّل تاريخًا هجريًا (أم القرى) إلى ميلادي بالبحث — يُستخدم للعد التنازلي للزيارة */
  function fromHijri(y, m, d) {
    const start = new Date(Date.UTC(2026, 0, 1));
    for (let k = 0; k < 900; k++) {
      const t = new Date(start.getTime() + k * 864e5);
      if (hijriNum(t) === `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`) return t;
    }
    return null;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function bytesToB64(bytes) { let s = ''; const ch = 0x8000; for (let i = 0; i < bytes.length; i += ch) s += String.fromCharCode.apply(null, bytes.subarray(i, i + ch)); return btoa(s); }
  function b64ToBytes(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function dataUrlToBytes(u) { return b64ToBytes(u.split(',')[1]); }
  function download(bytes, name, type) { const b = new Blob([bytes], { type: type || 'application/pdf' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function fmtPct(x) { return (Math.round(x * 10) / 10).toLocaleString('en-US'); }
  function arNum(n) { return String(n); }

  function toast(title, sub, kind) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (kind || 'ok');
    t.innerHTML = `<span>${kind === 'bad' ? '⛔' : kind === 'warn' ? '⚠️' : '✓'}</span><div>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    box.appendChild(t); setTimeout(() => { t.style.opacity = '0'; t.style.transition = '.4s'; setTimeout(() => t.remove(), 400); }, kind === 'bad' ? 7000 : 4200);
  }
  let busyEl;
  function busy(msg, pct) {
    if (msg === false) { busyEl && busyEl.remove(); busyEl = null; document.documentElement.classList.remove('is-busy'); return; }
    if (!busyEl) { busyEl = document.createElement('div'); busyEl.className = 'busy'; busyEl.innerHTML = '<div class="spinner"></div><div class="msg"></div><div class="bar progress hidden"><i style="width:0"></i></div>'; document.body.appendChild(busyEl); document.documentElement.classList.add('is-busy'); }
    busyEl.querySelector('.msg').textContent = msg;
    const bar = busyEl.querySelector('.bar');
    if (pct != null) { bar.classList.remove('hidden'); bar.firstChild.style.width = pct + '%'; } else bar.classList.add('hidden');
  }
  function modal(title, bodyHtml, opts) {
    opts = opts || {};
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${opts.narrow ? 'narrow' : ''}"><div class="modal-head"><h3>${title}</h3><span style="flex:1"></span>${opts.headExtra || ''}<button class="btn icon ghost" data-close title="إغلاق">✕</button></div><div class="modal-body">${bodyHtml}</div></div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); opts.onClose && opts.onClose(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape' && !opts.sticky) { const all = document.querySelectorAll('.modal-back'); if (all[all.length - 1] === back) close(); } };
    document.addEventListener('keydown', onKey);
    back.querySelector('[data-close]').onclick = close;
    back.addEventListener('mousedown', e => { if (e.target === back && !opts.sticky) close(); });
    return { el: back.querySelector('.modal'), body: back.querySelector('.modal-body'), close };
  }
  function ring(pct, size, stroke, color) {
    size = size || 120; stroke = stroke || 10; const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const id = 'g' + Math.random().toString(36).slice(2, 7);
    return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" style="stop-color:${color || 'var(--teal)'}"/><stop offset="1" style="stop-color:var(--gold-2)"/></linearGradient></defs><circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="bar" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke="url(#${id})" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - Math.min(100, pct) / 100)}"/></svg><div class="val"></div></div>`;
  }
  function animateRings(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => (root || document).querySelectorAll('.ring .bar[data-target]').forEach(b => b.style.strokeDashoffset = b.dataset.target)));
  }
  function countUp(el, to, dur, dec) {
    const t0 = performance.now(); dec = dec || 0;
    const step = t => { const k = Math.min(1, (t - t0) / (dur || 1400)); const e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  async function fontsReady() { try { await Promise.all(['400 16px "IBM Plex Sans Arabic"', '700 16px "IBM Plex Sans Arabic"', '800 16px "Tajawal"', '700 16px "Tajawal"'].map(f => document.fonts.load(f, 'أبج 123'))); } catch (e) { } }

  function modePill() {
    const m = mode();
    return `<span class="mode-pill ${m}"><span class="dot"></span>${m === 'cloud' ? 'متصل بالسحابة' : 'وضع المحاكاة المحلية'}</span>`;
  }

  window.MW = {
    S, indicators, byCode, slotsOf, TOTAL_SLOTS,
    get cfg() { return cfg; }, saveCfg, mode, on, emit,
    listEvidence, upload, archive, deleteEvidence, fileBytes, prefetch, getVisits, updateVisit, computeProgress, ping,
    getAssets, saveAssets, syncSeal,
    hijri, hijriNum, greg, fromHijri, esc, bytesToB64, b64ToBytes, dataUrlToBytes, download, fmtPct, arNum,
    toast, busy, modal, ring, animateRings, countUp, fontsReady, modePill,
    clearLocal: async () => { await idb('evidence', 'readwrite', st => st.clear()); await idb('blobs', 'readwrite', st => st.clear()); evCache = null; fileCache.clear(); emit('evidence'); }
  };
  if (cfg.adminToken) setTimeout(syncSeal, 1200);
  if (window.MW_SETUP_DONE && window.MW_SETUP_DONE.length) setTimeout(() => toast('تم ربط هذا الجهاز بالسحابة', MW_SETUP_DONE.includes('adminToken') ? 'صلاحية الإدارة: الرفع والأرشفة مفعّلة' : 'صلاحية العرض فقط', 'ok'), 700);
})();
