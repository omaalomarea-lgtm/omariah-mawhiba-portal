/* ══════════════════════════════════════════════════════════════════
   استيراد وتفكيك ملفات PDF السابقة (ملف معيار كامل ← شواهد مؤشرات)
   كل المعالجة داخل المتصفح (pdf.js للقراءة + pdf-lib للتفكيك والختم)،
   ولا يُرفع إلى السحابة إلا الشاهد الجاهز لكل موضع.
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const esc = MW.esc;

  // ─── قراءة الترويسة القديمة ───────────────────────────────────
  // [المعيار: X | المؤشر: Y | رقم الشاهد: مX-فY | رقم الصفحة: Z]
  const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function norm(t) {
    return String(t || '').normalize('NFKC')
      .replace(/[ً-ٰٟـ‌-‏‪-‮]/g, '')
      .replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[۰-۹]/g, d => FA.indexOf(d))
      .replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');
  }
  const valid = c => (MW.byCode[c] ? c : null);
  function parseCode(t) {
    let m;
    if ((m = t.match(/م\s*[-–—_/]?\s*(\d{1,2})\s*[-–—_/]?\s*ف\s*[-–—_/]?\s*(\d{1,2})/))) return valid(+m[1] + '.' + +m[2]);
    if ((m = t.match(/ف\s*(\d{1,2})\s*[-–—_/]\s*م\s*(\d{1,2})/))) return valid(+m[2] + '.' + +m[1]); // ترتيب بصري معكوس
    if ((m = t.match(/المؤ(?:شر|رش)\s*[:：]?\s*(\d{1,2})\s*[.٫,]\s*(\d{1,2})/))) return valid(+m[1] + '.' + +m[2]);
    const s = t.match(/المعيار\s*[:：]?\s*(\d{1,2})(?!\s*[.٫]\d)/), i = t.match(/المؤ(?:شر|رش)\s*[:：]?\s*(\d{1,2})(?!\s*[.٫,]\s*\d)/);
    if (s && i) return valid(+s[1] + '.' + +i[1]);
    return null;
  }
  const EMPTY_RX = /(لم\s*ي?\s*رفع\s*شاهد|رفع\s*شاهد\s*لهذا)/, INDEX_RX = /(فهرس|المحتويات|جدول المحتويات)/;

  // ─── قراءة الفهرس في أول الملف (المرجع الأول لتسكين الصفحات على المؤشرات) ───
  function findCodes(t) {
    const out = []; let m;
    const push = (c, i) => { if (valid(c) && !out.some(o => o.code === c)) out.push({ code: c, i }); };
    const r1 = /م\s*[-–—_/]?\s*(\d{1,2})\s*[-–—_/]?\s*ف\s*[-–—_/]?\s*(\d{1,2})/g; while ((m = r1.exec(t))) push(+m[1] + '.' + +m[2], m.index);
    const r2 = /ف\s*(\d{1,2})\s*[-–—_/]\s*م\s*(\d{1,2})/g; while ((m = r2.exec(t))) push(+m[2] + '.' + +m[1], m.index);
    const r3 = /(^|[^\d.٫])(\d{1,2})\s*[.٫]\s*(\d{1,2})(?![\d.٫])/g; while ((m = r3.exec(t))) push(+m[2] + '.' + +m[3], m.index);
    return out.sort((a, b) => a.i - b.i);
  }
  /** تجميع عناصر النص في أسطر حسب الارتفاع */
  function toLines(items) {
    const rows = [];
    items.slice().sort((a, b) => b.transform[5] - a.transform[5]).forEach(it => {
      const y = it.transform[5], h = Math.max(4, Math.abs(it.height || 10) * 0.55);
      let r = rows.find(r => Math.abs(r.y - y) < h); if (!r) { r = { y, items: [] }; rows.push(r); }
      r.items.push(it);
    });
    // ترتيب من اليمين لليسار مع مسافة عند الفجوات: يصلح ملفات المتصفح التي تحفظ كل حرف عنصرًا مستقلًا بترتيب بصري
    return rows.map(r => {
      r.items.sort((a, b) => b.transform[4] - a.transform[4]);
      let t = '', prev = null;
      r.items.forEach(it => { if (prev) { const gap = prev.transform[4] - (it.transform[4] + (it.width || 0)); if (gap > Math.max(1.5, Math.abs(it.height || 10) * 0.22) && !/\s$/.test(t)) t += ' '; } t += it.str; prev = it; });
      r.text = norm(t); return r;
    });
  }
  /** سطر فهرس ← {code, a, b, empty} */
  function indexLine(r) {
    const codes = findCodes(r.text); if (!codes.length) return null;
    const code = codes[0].code; let a = null, b = null, m;
    if ((m = r.text.match(/من\s*(?:ص(?:فحة)?\.?\s*)?(\d{1,4})\s*(?:الى|إلى|حتى|[-–—])\s*(?:ص(?:فحة)?\.?\s*)?(\d{1,4})/))) { a = +m[1]; b = +m[2]; }
    else {
      // أعمدة الأرقام الصرفة (رقم الصفحة غالبًا أقصى اليسار في الجداول العربية)
      const nums = r.items.filter(it => /^[\d٠-٩۰-۹\s\-–—]+$/.test(it.str.trim()) && it.str.trim()).sort((x, y) => x.transform[4] - y.transform[4]);
      const txt = norm(nums.map(i => i.str).join(' '));
      const digs = nums.filter(it => /\d|[٠-٩]/.test(it.str));
      if ((m = txt.match(/(\d{1,4})\s*[-–—]\s*(\d{1,4})/))) { a = +m[1]; b = +m[2]; }
      else if (digs.length >= 2 && digs[1].transform[4] - (digs[0].transform[4] + (digs[0].width || 0)) < 22) { a = +norm(digs[0].str).replace(/\D/g, ''); b = +norm(digs[1].str).replace(/\D/g, ''); }
      else if ((m = txt.match(/\d{1,4}/))) a = +m[0];
    }
    if (a != null && b != null && b < a) [a, b] = [b, a];
    return { code, a, b, empty: EMPTY_RX.test(r.text) || /لا\s*يوجد|غير\s*متوفر/.test(r.text) };
  }
  /** تحويل مدخلات الفهرس إلى خريطة صفحة ← مؤشر، مع ضبط الإزاحة بمطابقة الترويسات */
  function indexMap(entries, pages, idxLast) {
    const N = pages.length, list = entries.filter(e => !e.empty && e.a != null);
    if (!list.length) return { map: {}, off: 0 };
    const sorted = list.slice().sort((x, y) => x.a - y.a);
    const spans = sorted.map((e, k) => ({ code: e.code, a: e.a, b: e.b != null ? e.b : (k + 1 < sorted.length ? Math.max(e.a, sorted[k + 1].a - 1) : null) }));
    const build = off => { const map = {}; spans.forEach(s => { const end = s.b != null ? s.b + off : N; for (let n = s.a + off; n <= Math.min(N, end); n++) if (n >= 1 && n > idxLast) map[n] = s.code; }); return map; };
    const score = off => { const mp = build(off); let hit = 0, miss = 0; pages.forEach(p => { if (p.status === 'ok' && mp[p.n]) mp[p.n] === p.code ? hit++ : miss++; }); return hit - miss * 0.5 + (sorted[0].a + off === idxLast + 1 ? 0.25 : 0) - (off ? 0.01 : 0); };
    let best = 0, bs = score(0);
    for (let off = -5; off <= 30; off++) { const sc = score(off); if (sc > bs + 0.01) { bs = sc; best = off; } }
    if (bs <= 0.25 && sorted[0].a + best <= idxLast) best = idxLast - sorted[0].a + 1;
    return { map: build(best), off: best };
  }

  /** الإسناد: حسب الفهرس (الأساس) أو حسب ترويسات الصفحات */
  function assignAll(pages, basis) {
    const idxLast = Math.max(0, ...(pages.idxPages || []));
    const im = basis === 'index' && pages.index && pages.index.length ? indexMap(pages.index, pages, idxLast) : null;
    pages.basis = im ? 'index' : 'header'; pages.offset = im ? im.off : 0;
    let seen = false, prev = null;
    pages.forEach(pg => {
      pg.assign = null; pg.skip = false; pg.guess = false; pg.src = null;
      if (pg.status === 'empty' || pg.status === 'index') { pg.skip = true; prev = null; return; }
      if (im) {
        const c = im.map[pg.n];
        if (c) { pg.assign = { code: c }; pg.src = 'index'; if (pg.status === 'ok' && pg.code !== c) pg.guess = true; return; }
        if (pg.n <= idxLast || pg.status === 'cover') { pg.skip = true; if (pg.status === 'unknown') pg.status = 'cover'; return; }
      }
      if (pg.status === 'ok') { pg.assign = { code: pg.code }; pg.src = 'header'; seen = true; prev = pg; return; }
      if (!seen && pg.status === 'unknown' && !im) { pg.skip = true; pg.status = 'cover'; return; }
      if (prev && prev.assign) { pg.assign = { code: prev.assign.code }; pg.guess = true; }
    });
  }

  /** تحليل كل صفحات الملف: الرمز، التصنيف، وارتفاع شريط الترويسة القديم */
  async function analyze(doc, onProgress) {
    const pages = []; let sawOk = false;
    for (let n = 1; n <= doc.numPages; n++) {
      const p = await doc.getPage(n); const [x0, y0, x1, y1] = p.view; const H = y1 - y0;
      const tc = await p.getTextContent();
      const items = tc.items.filter(it => it.str && it.str.trim());
      const lines = toLines(items);
      const all = lines.map(r => r.text).join(' \n ');
      const top = items.filter(it => it.transform[5] > y1 - H * 0.2);
      const topTxt = lines.filter(r => r.y > y1 - H * 0.2).map(r => r.text).join(' \n ');
      const codesAll = findCodes(all), hdr0 = parseCode(topTxt);
      const isIndex = (INDEX_RX.test(all.slice(0, 400)) && codesAll.length >= 1 && (!hdr0 || codesAll.length >= 3)) || (!sawOk && !hdr0 && codesAll.length >= 3);
      let code = isIndex ? null : hdr0, maskTop = 0;
      if (!code && !isIndex) { const br = all.match(/[\[\]][^\[\]]*المعيار[^\[\]]*[\[\]]/); if (br) code = parseCode(br[0]); }
      if (code) {
        // أسفل عناصر الترويسة (التي تذكر المعيار/المؤشر/الشاهد/الصفحة أو الأقواس)
        // أسطر الترويسة = الأسطر العلوية التي فيها «المعيار» أو «رقم الشاهد» أو الأقواس/الفواصل
        const anchors = top.filter(it => /المعيار|رقم\s*الشاهد|رقم\s*الصفحة|[\[\]|]/.test(norm(it.str)));
        const ys = anchors.map(it => it.transform[5]);
        const hdr = top.filter(it => ys.some(y => Math.abs(it.transform[5] - y) < Math.max(3, Math.abs(it.height || 10) * 0.6)));
        if (hdr.length) { const minY = Math.min(...hdr.map(it => it.transform[5] - Math.abs(it.height || 10) * 0.35)); maskTop = Math.min(H * 0.2, Math.max(0, y1 - minY + 4)); }
      }
      let status;
      if (isIndex) status = 'index';
      else if (EMPTY_RX.test(all)) status = 'empty';
      else if (code) { status = 'ok'; sawOk = true; }
      else if (all.replace(/\s/g, '').length < 12) status = 'scan';
      else if (INDEX_RX.test(all.slice(0, 400))) status = 'index';
      else status = 'unknown';
      pages.push({ n, code, status, maskTop, rot: p.rotate || 0, view: p.view, assign: null, skip: false, guess: false, lines: isIndex ? lines : null });
      onProgress && onProgress(n, doc.numPages);
      if (n % 8 === 0) await new Promise(r => setTimeout(r));
    }
    // الفهرس: كل سطر فيه رقم مؤشر ونطاق صفحاته
    const index = [];
    pages.filter(p => p.status === 'index').forEach(p => p.lines.forEach(r => { const e = indexLine(r); if (e && !index.some(x => x.code === e.code && x.a === e.a)) index.push(e); }));
    pages.index = index; pages.idxPages = pages.filter(p => p.status === 'index').map(p => p.n);
    assignAll(pages, index.length ? 'index' : 'header');
    return pages;
  }

  // ─── الواجهة ───────────────────────────────────────────────────
  function open(evs, onDone, o) {
    o = o || {}; const STD = o.std ? MW.S.standards.find(x => String(x.number) === String(o.std)) : null;
    const inStd = code => !STD || String(code).split('.')[0] === String(STD.number);
    const st = { file: null, bytes: null, doc: null, pages: [], sel: new Set(), last: null, groups: [], mask: true, stampOn: true, existing: 'append',
      dateMode: 'today', customDate: localStorage.getItem('mw.customDate') || '', dateUnderStamp: localStorage.getItem('mw.dateUnder') === '1' };
    const m = MW.modal(STD ? `استيراد ملف المعيار ${STD.ordinal} وتفكيكه <span class="muted" style="font-size:14px">· ${esc(STD.title)}</span>` : 'استيراد وتفكيك ملفات PDF السابقة', `
      <div class="im-top">
        <div class="drop" id="imDrop"><b>${STD ? 'اسحب ملف المعيار ' + STD.ordinal + ' القديم (PDF) هنا' : 'اسحب ملف المعيار القديم (PDF) هنا'}</b><div class="muted" style="font-size:13px">أو اضغط للاختيار · يُقرأ الملف ويُفكَّك داخل المتصفح دون رفعه كاملًا</div></div>
        <input type="file" id="imIn" accept="application/pdf,.pdf" class="hidden">
        <div class="st-box im-opts"><h4>خيارات الاستيراد</h4>
          <label class="chk" style="margin-top:0"><input type="checkbox" id="imMask" checked>تغطية الترويسة القديمة بشريط أبيض ووضع الترويسة الرسمية الجديدة</label>
          <label class="chk"><input type="checkbox" id="imStamp" checked>ختم وتوقيع كل الصفحات وترقيمها (بالموضع المحفوظ)</label>
          <label class="f">إن كان للموضع شاهد معتمد</label>
          <select class="input" id="imExist"><option value="append">إلحاق الصفحات المستوردة بالشاهد الموجود</option><option value="replace">استبدال الشاهد الموجود</option><option value="clear">حذف كل شواهد المؤشر السابقة ثم رفع المستورد</option></select>
          ${Stamper.dateControls('im')}
        </div>
      </div>
      <div id="imWork"></div>`, { sticky: true, headExtra: '<button class="btn teal" id="imSave" disabled>اعتماد ورفع الشواهد</button>' });
    m.el.classList.add('wide');
    const $ = id => m.el.querySelector('#' + id);
    Stamper.wireDate(m.body, 'im', st);
    $('imMask').onchange = e => st.mask = e.target.checked;
    $('imStamp').onchange = e => st.stampOn = e.target.checked;
    $('imExist').onchange = e => { st.existing = e.target.value; renderGroups(); };
    const drop = $('imDrop'), fin = $('imIn');
    drop.onclick = () => fin.click();
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); };
    fin.onchange = () => { if (fin.files[0]) load(fin.files[0]); fin.value = ''; };

    // حصر التسكين في مؤشرات هذا المعيار فقط، وتنبيه إن كان الملف لمعيار آخر
    function restrict() {
      st.foreign = 0; if (!STD) return;
      st.pages.forEach(pg => { if (pg.assign && !inStd(pg.assign.code)) { pg.assign = null; pg.skip = true; pg.foreignPage = true; st.foreign++; } });
      const codes = (st.pages.index || []).map(e => e.code).concat(st.pages.filter(p => p.code).map(p => p.code));
      const mine = codes.filter(inStd).length, other = codes.length - mine;
      if (other && !mine) { const sn = String(codes[0]).split('.')[0]; MW.toast('هذا الملف لا يخص المعيار ' + STD.ordinal, 'فهرسه وترويساته تشير إلى المعيار ' + sn + ' — افتح استيراد ذلك المعيار من بطاقته', 'warn'); }
    }
    async function load(file) {
      try {
        MW.busy('قراءة الملف…', 0);
        st.file = file; st.bytes = new Uint8Array(await file.arrayBuffer());
        st.doc = await PDFK.openDoc(st.bytes);
        st.pages = await analyze(st.doc, (k, n) => MW.busy(`تحليل الصفحة ${k} من ${n}…`, 100 * k / n));
        restrict();
        st.sel.clear(); drop.innerHTML = `<b>${esc(file.name)}</b><div class="muted num" style="font-size:13px">${st.pages.length} صفحة · ${(st.bytes.length / 1048576).toFixed(1)} م.ب — اضغط لاختيار ملف آخر</div>`;
        renderWork();
      } catch (e) { MW.toast('تعذر قراءة الملف', e.message, 'bad'); console.error(e); }
      finally { MW.busy(false); }
    }

    // ─── تجميع الصفحات في شواهد (مؤشر + رقم ملف) ───
    function defaultFile(code) {
      const slots = MW.slotsOf(MW.byCode[code]).filter(s => s.kind === 'evidence');
      const free = slots.find(s => !evs.some(e => e.indicator === code && e.kind === 'evidence' && e.fileNumber === s.number));
      return (free || slots[0] || { number: 1 }).number;
    }
    function buildGroups() {
      const map = new Map(), order = [];
      st.pages.forEach(pg => {
        if (pg.skip || !pg.assign) return;
        if (pg.assign.file == null) pg.assign.file = (st.fileFor[pg.assign.code] ??= defaultFile(pg.assign.code));
        const k = pg.assign.code + '|' + pg.assign.file;
        if (!map.has(k)) { const old = (st.groups.find(g => g.key === k) || {}); const g = { key: k, code: pg.assign.code, file: pg.assign.file, pages: [], include: old.include ?? true, title: old.title }; map.set(k, g); order.push(g); }
        map.get(k).pages.push(pg.n);
      });
      order.forEach(g => { if (!g.title) g.title = 'شواهد المؤشر ' + g.code; });
      order.sort((a, b) => MW.indicators.indexOf(MW.byCode[a.code]) - MW.indicators.indexOf(MW.byCode[b.code]) || a.file - b.file);
      st.groups = order;
    }
    st.fileFor = {};
    const ranges = ns => { const out = []; let a = null, b = null; ns.forEach(n => { if (a == null) { a = b = n; } else if (n === b + 1) b = n; else { out.push(a === b ? a : a + '-' + b); a = b = n; } }); if (a != null) out.push(a === b ? a : a + '-' + b); return out.join('، '); };

    function renderWork() {
      const P = st.pages, cnt = s => P.filter(p => p.status === s).length;
      const need = P.filter(p => !p.skip && !p.assign).length;
      $('imWork').innerHTML = `
        <div class="im-sum">
          <span class="chip num">${P.length} صفحة</span><span class="chip ok num">${cnt('ok')} بترويسة مقروءة</span>
          <span class="chip num">${cnt('cover') + cnt('index')} غلاف/فهرس</span>${P.basis === 'index' ? `<span class="chip teal num">التسكين حسب الفهرس: ${new Set(P.index.filter(e => !e.empty && e.a != null).map(e => e.code)).size} مؤشرًا</span>` : ''}<span class="chip num">${cnt('empty')} «لم يُرفع شاهد»</span>${st.foreign ? `<span class="chip warn num">${st.foreign} صفحة لمعيار آخر تُتجاهل</span>` : ''}${(() => { const mx = Math.max(0, ...(P.index || []).filter(e => !e.empty).map(e => (e.b ?? e.a) || 0)) + (P.offset || 0); const miss = (P.index || []).filter(e => !e.empty && e.a != null && e.a + (P.offset || 0) > P.length).map(e => e.code); return mx > P.length ? `<span class="chip bad num" title="الصفحات الناقصة لم تُحفظ في ملف PDF">الملف ناقص: الفهرس حتى صفحة ${mx} والملف ${P.length} صفحة${miss.length ? ' · بلا صفحات: ' + miss.join('، ') : ''}</span>` : ''; })()}
          ${cnt('scan') ? `<span class="chip warn num">${cnt('scan')} ممسوحة بلا نص</span>` : ''}<span class="chip ${need ? 'bad' : 'ok'} num" id="imNeed">${need} بحاجة إسناد</span>
        </div>
        <div class="sec"><h3>الفهرس المقروء من أول الملف</h3><span class="line"></span><span class="muted" style="font-size:12.5px">${P.idxPages && P.idxPages.length ? 'صفحة الفهرس: ' + P.idxPages.join('، ') + (P.offset ? ' · إزاحة الترقيم ' + P.offset : '') : 'لم يُعثر على فهرس — أضف أسطره يدويًا أو اعتمد الترويسات'}</span></div>
        <div class="card im-idx" style="padding:10px 12px">
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
            <label class="muted" style="font-size:13px">أساس تسكين الصفحات</label>
            <select class="input" id="imBasis" style="max-width:290px"><option value="index" ${P.basis === 'index' ? 'selected' : ''}>الفهرس المرفق في أول الملف (موصى به)</option><option value="header" ${P.basis === 'header' ? 'selected' : ''}>ترويسة كل صفحة</option></select>
            <span style="flex:1"></span><button class="btn sm" id="imIdxAdd">+ سطر</button><button class="btn sm primary" id="imIdxGo">تطبيق الفهرس على الصفحات</button>
          </div>
          <table class="t"><thead><tr><th>المؤشر</th><th>اسم المؤشر</th><th>من صفحة</th><th>إلى صفحة</th><th>ملاحظة</th><th></th></tr></thead><tbody id="imIdx"></tbody></table>
          <div class="muted" style="font-size:12px;margin-top:6px">أرقام الصفحات كما في الفهرس؛ تُضبط الإزاحة تلقائيًا بمطابقة الترويسات. اترك «إلى» فارغًا ليمتد حتى بداية المؤشر التالي.</div>
        </div>
        <div class="sec"><h3>جدول المراجعة قبل الاعتماد</h3><span class="line"></span><span class="muted" style="font-size:12.5px">غيّر الملف أو العنوان، أو ألغِ تحديد ما لا تريد رفعه</span></div>
        <div class="card" style="padding:6px 8px"><table class="t im-t"><thead><tr><th></th><th>المؤشر</th><th>ترتيب الشاهد</th><th>عنوان الشاهد</th><th>الصفحات</th><th>الحالة</th></tr></thead><tbody id="imGroups"></tbody></table></div>
        <div class="sec"><h3>صفحات الملف</h3><span class="line"></span><span class="muted" style="font-size:12.5px">اضغط لتحديد صفحة · Shift لتحديد نطاق · ثم أسندها أو تجاهلها</span></div>
        <div class="im-bar card">
          <input class="input" id="imRng" style="max-width:170px" placeholder="نطاق: 5-12">
          <button class="btn sm" id="imRngGo">تحديد</button>
          <span class="chip num" id="imSelN">0 محددة</span>
          <span style="width:10px"></span>
          <label class="muted" style="font-size:13px">إسناد إلى المؤشر</label>
          <input class="input num" id="imCode" list="imCodes" style="max-width:110px" placeholder="4.9">
          <datalist id="imCodes">${MW.indicators.filter(i => inStd(i.code)).map(i => `<option value="${i.code}">${esc(i.title.slice(0, 60))}</option>`).join('')}</datalist>
          <select class="input" id="imFile" style="max-width:300px"></select>
          <button class="btn sm primary" id="imAssign">إسناد المحدد</button>
          <button class="btn sm" id="imSkip">تجاهل المحدد</button>
          <button class="btn sm ghost" id="imClr">إلغاء التحديد</button>
        </div>
        <div class="pg-grid im-grid" id="imGrid">${P.map(pg => `<div class="pg-th im-th" data-p="${pg.n}"><div class="pg-img"><span class="muted">…</span></div><div class="im-lbl"></div></div>`).join('')}</div>`;
      const grid = $('imGrid');
      P.index = P.index || [];
      const idxBody = () => {
        $('imIdx').innerHTML = P.index.length ? P.index.map((e, k) => `<tr data-k="${k}"><td><input class="input num" data-c value="${e.code}" list="imCodes" style="width:78px"></td><td class="muted" style="font-size:12.5px">${esc(((MW.byCode[e.code] || {}).title || '—').slice(0, 70))}</td>
          <td><input class="input num" data-a value="${e.a ?? ''}" style="width:70px"></td><td><input class="input num" data-b value="${e.b ?? ''}" style="width:70px"></td>
          <td>${e.empty ? '<span class="chip">لم يُرفع شاهد</span>' : ''}</td><td><button class="btn sm ghost danger" data-x>✕</button></td></tr>`).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:12px">لا أسطر</td></tr>';
        $('imIdx').querySelectorAll('tr[data-k]').forEach(tr => {
          const e = P.index[+tr.dataset.k]; const num = v => { v = String(v).replace(/[٠-٩]/g, d => AR.indexOf(d)).trim(); return v === '' ? null : +v; };
          tr.querySelector('[data-c]').onchange = ev => { e.code = ev.target.value.trim(); idxBody(); };
          tr.querySelector('[data-a]').onchange = ev => { e.a = num(ev.target.value); e.empty = false; };
          tr.querySelector('[data-b]').onchange = ev => { e.b = num(ev.target.value); };
          tr.querySelector('[data-x]').onclick = () => { P.index.splice(+tr.dataset.k, 1); idxBody(); };
        });
      };
      idxBody();
      $('imIdxAdd').onclick = () => { P.index.push({ code: '', a: null, b: null, empty: false }); idxBody(); };
      $('imIdxGo').onclick = () => {
        const bad = P.index.filter(e => !MW.byCode[e.code]); if (bad.length) return MW.toast('رقم مؤشر غير صحيح في الفهرس', bad.map(e => e.code || 'فارغ').join('، '), 'warn');
        assignAll(P, $('imBasis').value); restrict(); st.groups = []; renderWork(); MW.toast(P.basis === 'index' ? 'تم تسكين الصفحات حسب الفهرس' : 'تم تسكين الصفحات حسب الترويسات', '', 'ok');
      };
      $('imBasis').onchange = () => $('imIdxGo').click();
      const io = new IntersectionObserver(en => en.forEach(async x => {
        if (!x.isIntersecting) return; io.unobserve(x.target);
        try {
          const p = await st.doc.getPage(+x.target.dataset.p); const vp0 = p.getViewport({ scale: 1 }); const vp = p.getViewport({ scale: 220 / vp0.width });
          const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          const pg = st.pages[+x.target.dataset.p - 1];
          if (pg.maskTop && st.mask) { const sh = document.createElement('div'); sh.className = 'im-mask'; sh.style.height = (100 * pg.maskTop / vp0.height) + '%'; x.target.querySelector('.pg-img').appendChild(sh); }
          const box = x.target.querySelector('.pg-img'); box.querySelector('span') && box.querySelector('span').remove(); box.prepend(cv);
        } catch (e) { }
      }), { root: m.el, rootMargin: '400px' });
      grid.querySelectorAll('.im-th').forEach(t => io.observe(t));
      st.io && st.io.disconnect(); st.io = io;
      grid.onclick = e => {
        const t = e.target.closest('.im-th'); if (!t) return; const n = +t.dataset.p;
        if (e.shiftKey && st.last) { const [a, b] = [Math.min(st.last, n), Math.max(st.last, n)]; for (let i = a; i <= b; i++) st.sel.add(i); }
        else st.sel.has(n) ? st.sel.delete(n) : st.sel.add(n);
        st.last = n; paint();
      };
      $('imRngGo').onclick = () => { $('imRng').value.replace(/[٠-٩]/g, d => AR.indexOf(d)).split(/[,،\s]+/).forEach(part => { const r = part.split(/[-–]/).map(Number); if (!r[0]) return; for (let i = Math.max(1, r[0]); i <= Math.min(P.length, r[1] || r[0]); i++) st.sel.add(i); }); paint(); };
      $('imClr').onclick = () => { st.sel.clear(); paint(); };
      const fillFiles = () => {
        const ind = MW.byCode[$('imCode').value.trim()]; const sel = $('imFile');
        sel.innerHTML = ind ? MW.slotsOf(ind).filter(s => s.kind === 'evidence').map(s => `<option value="${s.number}">الترتيب ${s.number}</option>`).join('') : '<option value="">اكتب رقم مؤشر صحيح</option>';
        if (ind) sel.value = st.fileFor[ind.code] || defaultFile(ind.code);
      };
      $('imCode').oninput = fillFiles; fillFiles();
      $('imAssign').onclick = () => {
        const code = $('imCode').value.trim(); if (MW.byCode[code] && !inStd(code)) return MW.toast('هذا المؤشر ليس من المعيار ' + STD.ordinal, '', 'warn'); if (!MW.byCode[code]) return MW.toast('رقم المؤشر غير موجود في الدليل', 'مثال صحيح: 4.9', 'warn');
        if (!st.sel.size) return MW.toast('حدد صفحة أو أكثر أولًا', '', 'warn');
        const file = +$('imFile').value; st.sel.forEach(n => { const pg = P[n - 1]; pg.assign = { code, file }; pg.skip = false; pg.guess = false; });
        st.sel.clear(); paint();
      };
      $('imSkip').onclick = () => { st.sel.forEach(n => { P[n - 1].skip = true; P[n - 1].assign = null; }); st.sel.clear(); paint(); };
      paint();
    }

    function paint() {
      const P = st.pages; buildGroups();
      const grid = $('imGrid'); if (!grid) return;
      grid.querySelectorAll('.im-th').forEach(t => {
        const pg = P[+t.dataset.p - 1];
        t.classList.toggle('sel', st.sel.has(pg.n)); t.classList.toggle('skip', pg.skip); t.classList.toggle('need', !pg.skip && !pg.assign); t.classList.toggle('guess', !!pg.guess && !pg.skip);
        const why = { cover: 'غلاف', index: 'فهرس', empty: 'لم يُرفع شاهد', scan: 'ممسوحة', unknown: 'بلا ترويسة' }[pg.status] || '';
        t.querySelector('.im-lbl').innerHTML = `<span class="num">${pg.n}</span>` + (pg.skip ? `<span class="chip">متجاهلة${why ? ' · ' + why : ''}</span>` : pg.assign ? `<span class="chip ${pg.guess ? 'warn' : 'teal'} num" title="${pg.src === 'index' ? 'حسب الفهرس' + (pg.guess ? ' (الترويسة تقول ' + pg.code + ')' : '') : pg.src === 'header' ? 'حسب الترويسة' : 'مُلحقة بما قبلها'}">${pg.assign.code} / ${pg.assign.file}${pg.src === 'index' ? ' · فهرس' : ''}</span>` : `<span class="chip bad">بحاجة إسناد${why ? ' · ' + why : ''}</span>`);
      });
      $('imSelN').textContent = st.sel.size + ' محددة';
      const need = P.filter(p => !p.skip && !p.assign).length; const ne = $('imNeed'); ne.textContent = need + ' بحاجة إسناد'; ne.className = 'chip num ' + (need ? 'bad' : 'ok');
      renderGroups();
    }

    function renderGroups() {
      const tb = $('imGroups'); if (!tb) return;
      tb.innerHTML = st.groups.length ? st.groups.map((g, k) => {
        const ind = MW.byCode[g.code]; const slots = MW.slotsOf(ind).filter(s => s.kind === 'evidence');
        const ex = evs.find(e => e.indicator === g.code && e.kind === 'evidence' && e.fileNumber === g.file);
        return `<tr data-k="${k}"><td><input type="checkbox" data-inc ${g.include ? 'checked' : ''}></td>
          <td><b class="teal num">${g.code}</b><div class="muted" style="font-size:12px;max-width:260px">${esc(ind.title.slice(0, 80))}</div></td>
          <td><select class="input" data-file style="min-width:120px">${slots.map(s => `<option value="${s.number}" ${s.number === g.file ? 'selected' : ''}>الترتيب ${s.number}</option>`).join('')}</select></td>
          <td><input class="input" data-title value="${esc(g.title)}"></td>
          <td class="num"><b>${g.pages.length}</b><div class="muted" style="font-size:12px">ص ${ranges(g.pages)}</div></td>
          <td>${st.existing === 'clear' && evs.some(e => e.indicator === g.code) ? '<span class="chip bad">تُحذف شواهد المؤشر السابقة</span>' : ex ? `<span class="chip warn">${st.existing === 'append' ? 'يُلحق بشاهد موجود' : 'يستبدل شاهدًا موجودًا'}</span>` : '<span class="chip ok">موضع جديد</span>'}</td></tr>`;
      }).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:18px">لا شواهد مسندة بعد — أسند الصفحات من الشبكة أدناه</td></tr>';
      tb.querySelectorAll('tr[data-k]').forEach(tr => {
        const g = st.groups[+tr.dataset.k];
        tr.querySelector('[data-inc]').onchange = e => { g.include = e.target.checked; upd(); };
        tr.querySelector('[data-title]').oninput = e => { g.title = e.target.value; };
        tr.querySelector('[data-file]').onchange = e => {
          const nf = +e.target.value; st.pages.forEach(pg => { if (pg.assign && pg.assign.code === g.code && pg.assign.file === g.file) pg.assign.file = nf; });
          paint();
        };
      });
      upd();
    }
    function upd() { const n = st.groups.filter(g => g.include).length; const b = $('imSave'); b.disabled = !n; b.textContent = n ? `اعتماد ورفع ${n} شاهدًا` : 'اعتماد ورفع الشواهد'; }

    // ─── التنفيذ: تفكيك ← تغطية الترويسة ← ختم ← (إلحاق) ← رفع ───
    $('imSave').onclick = async () => {
      const todo = st.groups.filter(g => g.include); if (!todo.length) return;
      if (MW.mode() === 'cloud' && !MW.cfg.adminToken) return MW.toast('الرفع يحتاج رمز الإدارة', 'أدخله من «الإعدادات والربط»', 'warn');
      await MW.fontsReady();
      const src = await PDFLib.PDFDocument.load(st.bytes, { ignoreEncryption: true });
      const opts = Stamper.defaults(); let ok = 0; const fails = []; const cleared = new Set();
      // خط إنتاج: تجهيز الشاهد التالي (تفكيك + ختم) أثناء رفع السابق، مع رفعين متزامنين كحد أقصى
      const LIMIT = 2, active = new Set(); let up = 0, prepared = 0;
      const status = (msg) => MW.busy(`${msg} · جُهّز ${prepared}/${todo.length} · رُفع ${up}/${todo.length}`, 100 * (prepared + up) / (2 * todo.length));
      const sendOne = (g, job) => {
        const pr = MW.upload(job).then(() => { ok++; up++; g.include = false; status(active.size > 1 ? 'جارٍ الرفع' : 'آخر الرفعات'); })
          .catch(e => { console.error(e); up++; fails.push(g.code + '/' + g.file + ': ' + e.message); })
          .finally(() => active.delete(pr));
        active.add(pr);
      };
      for (let k = 0; k < todo.length; k++) {
        const g = todo[k]; const tag = `المؤشر ${g.code} · الملف ${g.file}`;
        try {
          status('تفكيك ' + tag);
          const out = await PDFLib.PDFDocument.create();
          const copied = await out.copyPages(src, g.pages.map(n => n - 1));
          copied.forEach((pg, i) => {
            out.addPage(pg); const meta = st.pages[g.pages[i] - 1];
            if (st.mask && meta.maskTop && !meta.rot) { const b = pg.getMediaBox(); const top = meta.view[3]; pg.drawRectangle({ x: b.x, y: top - meta.maskTop, width: b.width, height: meta.maskTop + 1, color: PDFLib.rgb(1, 1, 1) }); }
          });
          let bytes = await out.save(); let pages = g.pages.length;
          if (st.stampOn || st.mask) {
            status('ختم وترويسة ' + tag);
            const r = await PDFK.stampAll(bytes, Object.assign({}, opts, {
              indicator: g.code, fileNumber: g.file, title: g.title,
              stamp: st.stampOn ? opts.stamp : { enabled: false }, sign: st.stampOn ? opts.sign : { enabled: false },
              header: true, footer: st.stampOn, pageNumbers: st.stampOn, dateMode: st.dateMode, customDate: st.customDate, dateUnderStamp: st.dateUnderStamp
            }));
            bytes = r.bytes;
          }
          if (st.existing === 'clear' && !cleared.has(g.code)) {
            cleared.add(g.code);
            const olds = evs.filter(e => e.indicator === g.code);
            for (let j = 0; j < olds.length; j++) { status(`حذف شواهد المؤشر ${g.code} السابقة (${j + 1}/${olds.length})`); await MW.deleteEvidence(olds[j].id); }
            evs = evs.filter(e => e.indicator !== g.code);
          }
          const ex = evs.find(e => e.indicator === g.code && e.kind === 'evidence' && e.fileNumber === g.file);
          if (ex && st.existing === 'append') {
            status('دمج مع الشاهد الموجود ' + tag);
            const merged = await PDFK.assemble([await MW.fileBytes(ex), bytes]); bytes = merged.bytes; pages = merged.pages;
          }
          prepared++;
          while (active.size >= LIMIT) await Promise.race(active);
          sendOne(g, { indicator: g.code, fileNumber: g.file, kind: 'evidence', title: g.title.trim() || 'شاهد مستورد', bytes, pages,
            approvedBy: MW.cfg.approver, academicYear: st.dateMode === 'previous' ? 'previous' : 'current', notes: 'مستورد من: ' + st.file.name, keywords: 'مستورد' });
          status('جارٍ الرفع');
        } catch (e) { console.error(e); prepared++; up++; fails.push(g.code + '/' + g.file + ': ' + e.message); }
      }
      while (active.size) await Promise.race(active);
      MW.busy(false);
      if (ok) MW.toast(`تم اعتماد ورفع ${ok} شاهدًا`, fails.length ? `تعذر ${fails.length}` : 'من الملف ' + st.file.name, fails.length ? 'warn' : 'ok');
      if (fails.length) MW.toast('شواهد لم تُرفع', fails.join(' · '), 'bad');
      evs = await MW.listEvidence(true).catch(() => evs);
      renderGroups(); onDone && onDone();
    };
  }

  window.Importer = { open, analyze, parseCode, norm, findCodes, indexLine, indexMap, assignAll };
})();
