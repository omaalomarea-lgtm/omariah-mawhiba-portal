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
    if ((m = t.match(/م\s*(\d{1,2})\s*[-–—_/]\s*ف\s*(\d{1,2})/))) return valid(+m[1] + '.' + +m[2]);
    if ((m = t.match(/ف\s*(\d{1,2})\s*[-–—_/]\s*م\s*(\d{1,2})/))) return valid(+m[2] + '.' + +m[1]); // ترتيب بصري معكوس
    if ((m = t.match(/المؤشر\s*[:：]?\s*(\d{1,2})\s*[.٫,]\s*(\d{1,2})/))) return valid(+m[1] + '.' + +m[2]);
    const s = t.match(/المعيار\s*[:：]?\s*(\d{1,2})(?!\s*[.٫]\d)/), i = t.match(/المؤشر\s*[:：]?\s*(\d{1,2})(?!\s*[.٫,]\s*\d)/);
    if (s && i) return valid(+s[1] + '.' + +i[1]);
    return null;
  }
  const EMPTY_RX = /(لم\s*ي?\s*رفع\s*شاهد|رفع\s*شاهد\s*لهذا)/, INDEX_RX = /(فهرس|المحتويات|جدول المحتويات)/;

  /** تحليل كل صفحات الملف: الرمز، التصنيف، وارتفاع شريط الترويسة القديم */
  async function analyze(doc, onProgress) {
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const p = await doc.getPage(n); const [x0, y0, x1, y1] = p.view; const H = y1 - y0;
      const tc = await p.getTextContent();
      const items = tc.items.filter(it => it.str && it.str.trim());
      const all = norm(items.map(it => it.str).join(' '));
      const top = items.filter(it => it.transform[5] > y1 - H * 0.2);
      const topTxt = norm(top.map(it => it.str).join(' '));
      let code = parseCode(topTxt), maskTop = 0;
      if (!code) { const br = all.match(/\[[^\]]*المعيار[^\]]*\]/); if (br) code = parseCode(br[0]); }
      if (code) {
        // أسفل عناصر الترويسة (التي تذكر المعيار/المؤشر/الشاهد/الصفحة أو الأقواس)
        // أسطر الترويسة = الأسطر العلوية التي فيها «المعيار» أو «رقم الشاهد» أو الأقواس/الفواصل
        const anchors = top.filter(it => /المعيار|رقم\s*الشاهد|رقم\s*الصفحة|[\[\]|]/.test(norm(it.str)));
        const ys = anchors.map(it => it.transform[5]);
        const hdr = top.filter(it => ys.some(y => Math.abs(it.transform[5] - y) < Math.max(3, Math.abs(it.height || 10) * 0.6)));
        if (hdr.length) { const minY = Math.min(...hdr.map(it => it.transform[5] - Math.abs(it.height || 10) * 0.35)); maskTop = Math.min(H * 0.2, Math.max(0, y1 - minY + 4)); }
      }
      let status;
      if (EMPTY_RX.test(all)) status = 'empty';
      else if (code) status = 'ok';
      else if (all.replace(/\s/g, '').length < 12) status = 'scan';
      else if (INDEX_RX.test(all.slice(0, 400))) status = 'index';
      else status = 'unknown';
      pages.push({ n, code, status, maskTop, rot: p.rotate || 0, view: p.view, assign: null, skip: false, guess: false });
      onProgress && onProgress(n, doc.numPages);
      if (n % 8 === 0) await new Promise(r => setTimeout(r));
    }
    // الإسناد الأولي: صفحات الشواهد لمؤشرها، والغلاف/الفهرس/الفارغة تُتجاهل،
    // وما لا ترويسة له بين صفحات شاهد يُلحق بما قبله (مع تمييزه للمراجعة)
    let seen = false, prev = null;
    pages.forEach(pg => {
      if (pg.status === 'ok') { pg.assign = { code: pg.code }; seen = true; prev = pg; return; }
      if (pg.status === 'empty' || pg.status === 'index') { pg.skip = true; prev = null; return; }
      if (!seen && pg.status === 'unknown') { pg.skip = true; pg.status = 'cover'; return; }
      if (prev && prev.assign) { pg.assign = { code: prev.assign.code }; pg.guess = true; }
    });
    return pages;
  }

  // ─── الواجهة ───────────────────────────────────────────────────
  function open(evs, onDone) {
    const st = { file: null, bytes: null, doc: null, pages: [], sel: new Set(), last: null, groups: [], mask: true, stampOn: true, existing: 'append',
      dateMode: 'today', customDate: localStorage.getItem('mw.customDate') || '', dateUnderStamp: localStorage.getItem('mw.dateUnder') === '1' };
    const m = MW.modal('استيراد وتفكيك ملفات PDF السابقة', `
      <div class="im-top">
        <div class="drop" id="imDrop"><b>اسحب ملف المعيار القديم (PDF) هنا</b><div class="muted" style="font-size:13px">أو اضغط للاختيار · يُقرأ الملف ويُفكَّك داخل المتصفح دون رفعه كاملًا</div></div>
        <input type="file" id="imIn" accept="application/pdf,.pdf" class="hidden">
        <div class="st-box im-opts"><h4>خيارات الاستيراد</h4>
          <label class="chk" style="margin-top:0"><input type="checkbox" id="imMask" checked>تغطية الترويسة القديمة بشريط أبيض ووضع الترويسة الرسمية الجديدة</label>
          <label class="chk"><input type="checkbox" id="imStamp" checked>ختم وتوقيع كل الصفحات وترقيمها (بالموضع المحفوظ)</label>
          <label class="f">إن كان للموضع شاهد معتمد</label>
          <select class="input" id="imExist"><option value="append">إلحاق الصفحات المستوردة بالشاهد الموجود</option><option value="replace">استبدال الشاهد الموجود</option></select>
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

    async function load(file) {
      try {
        MW.busy('قراءة الملف…', 0);
        st.file = file; st.bytes = new Uint8Array(await file.arrayBuffer());
        st.doc = await PDFK.openDoc(st.bytes);
        st.pages = await analyze(st.doc, (k, n) => MW.busy(`تحليل الصفحة ${k} من ${n}…`, 100 * k / n));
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
      order.forEach(g => { if (!g.title) { const sl = MW.slotsOf(MW.byCode[g.code]).find(s => s.kind === 'evidence' && s.number === g.file); g.title = sl ? sl.label : 'شاهد مستورد'; } });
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
          <span class="chip num">${cnt('cover') + cnt('index')} غلاف/فهرس</span><span class="chip num">${cnt('empty')} «لم يُرفع شاهد»</span>
          ${cnt('scan') ? `<span class="chip warn num">${cnt('scan')} ممسوحة بلا نص</span>` : ''}<span class="chip ${need ? 'bad' : 'ok'} num" id="imNeed">${need} بحاجة إسناد</span>
        </div>
        <div class="sec"><h3>جدول المراجعة قبل الاعتماد</h3><span class="line"></span><span class="muted" style="font-size:12.5px">غيّر الملف أو العنوان، أو ألغِ تحديد ما لا تريد رفعه</span></div>
        <div class="card" style="padding:6px 8px"><table class="t im-t"><thead><tr><th></th><th>المؤشر</th><th>الملف في الدليل الجديد</th><th>عنوان الشاهد</th><th>الصفحات</th><th>الحالة</th></tr></thead><tbody id="imGroups"></tbody></table></div>
        <div class="sec"><h3>صفحات الملف</h3><span class="line"></span><span class="muted" style="font-size:12.5px">اضغط لتحديد صفحة · Shift لتحديد نطاق · ثم أسندها أو تجاهلها</span></div>
        <div class="im-bar card">
          <input class="input" id="imRng" style="max-width:170px" placeholder="نطاق: 5-12">
          <button class="btn sm" id="imRngGo">تحديد</button>
          <span class="chip num" id="imSelN">0 محددة</span>
          <span style="width:10px"></span>
          <label class="muted" style="font-size:13px">إسناد إلى المؤشر</label>
          <input class="input num" id="imCode" list="imCodes" style="max-width:110px" placeholder="4.9">
          <datalist id="imCodes">${MW.indicators.map(i => `<option value="${i.code}">${esc(i.title.slice(0, 60))}</option>`).join('')}</datalist>
          <select class="input" id="imFile" style="max-width:300px"></select>
          <button class="btn sm primary" id="imAssign">إسناد المحدد</button>
          <button class="btn sm" id="imSkip">تجاهل المحدد</button>
          <button class="btn sm ghost" id="imClr">إلغاء التحديد</button>
        </div>
        <div class="pg-grid im-grid" id="imGrid">${P.map(pg => `<div class="pg-th im-th" data-p="${pg.n}"><div class="pg-img"><span class="muted">…</span></div><div class="im-lbl"></div></div>`).join('')}</div>`;
      const grid = $('imGrid');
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
        sel.innerHTML = ind ? MW.slotsOf(ind).filter(s => s.kind === 'evidence').map(s => `<option value="${s.number}">الملف ${s.number} — ${esc(s.label.slice(0, 50))}</option>`).join('') : '<option value="">اكتب رقم مؤشر صحيح</option>';
        if (ind) sel.value = st.fileFor[ind.code] || defaultFile(ind.code);
      };
      $('imCode').oninput = fillFiles; fillFiles();
      $('imAssign').onclick = () => {
        const code = $('imCode').value.trim(); if (!MW.byCode[code]) return MW.toast('رقم المؤشر غير موجود في الدليل', 'مثال صحيح: 4.9', 'warn');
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
        t.querySelector('.im-lbl').innerHTML = `<span class="num">${pg.n}</span>` + (pg.skip ? `<span class="chip">متجاهلة${why ? ' · ' + why : ''}</span>` : pg.assign ? `<span class="chip ${pg.guess ? 'warn' : 'teal'} num">${pg.assign.code} / ${pg.assign.file}</span>` : `<span class="chip bad">بحاجة إسناد${why ? ' · ' + why : ''}</span>`);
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
          <td><select class="input" data-file style="min-width:220px">${slots.map(s => `<option value="${s.number}" ${s.number === g.file ? 'selected' : ''}>الملف ${s.number} — ${esc(s.label.slice(0, 46))}</option>`).join('')}</select></td>
          <td><input class="input" data-title value="${esc(g.title)}"></td>
          <td class="num"><b>${g.pages.length}</b><div class="muted" style="font-size:12px">ص ${ranges(g.pages)}</div></td>
          <td>${ex ? `<span class="chip warn">${st.existing === 'append' ? 'يُلحق بشاهد موجود' : 'يستبدل شاهدًا موجودًا'}</span>` : '<span class="chip ok">موضع جديد</span>'}</td></tr>`;
      }).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:18px">لا شواهد مسندة بعد — أسند الصفحات من الشبكة أدناه</td></tr>';
      tb.querySelectorAll('tr[data-k]').forEach(tr => {
        const g = st.groups[+tr.dataset.k];
        tr.querySelector('[data-inc]').onchange = e => { g.include = e.target.checked; upd(); };
        tr.querySelector('[data-title]').oninput = e => { g.title = e.target.value; };
        tr.querySelector('[data-file]').onchange = e => {
          const nf = +e.target.value; st.pages.forEach(pg => { if (pg.assign && pg.assign.code === g.code && pg.assign.file === g.file) pg.assign.file = nf; });
          const sl = MW.slotsOf(MW.byCode[g.code]).find(s => s.number === nf); g.title = sl ? sl.label : g.title; paint();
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
      const opts = Stamper.defaults(); let ok = 0; const fails = [];
      for (let k = 0; k < todo.length; k++) {
        const g = todo[k]; const tag = `(${k + 1}/${todo.length}) المؤشر ${g.code} · الملف ${g.file}`;
        try {
          MW.busy('تفكيك ' + tag, 100 * k / todo.length);
          const out = await PDFLib.PDFDocument.create();
          const copied = await out.copyPages(src, g.pages.map(n => n - 1));
          copied.forEach((pg, i) => {
            out.addPage(pg); const meta = st.pages[g.pages[i] - 1];
            if (st.mask && meta.maskTop && !meta.rot) { const b = pg.getMediaBox(); const top = meta.view[3]; pg.drawRectangle({ x: b.x, y: top - meta.maskTop, width: b.width, height: meta.maskTop + 1, color: PDFLib.rgb(1, 1, 1) }); }
          });
          let bytes = await out.save(); let pages = g.pages.length;
          if (st.stampOn || st.mask) {
            MW.busy('ختم وترويسة ' + tag, 100 * (k + .4) / todo.length);
            const r = await PDFK.stampAll(bytes, Object.assign({}, opts, {
              indicator: g.code, fileNumber: g.file, title: g.title,
              stamp: st.stampOn ? opts.stamp : { enabled: false }, sign: st.stampOn ? opts.sign : { enabled: false },
              header: true, footer: st.stampOn, pageNumbers: st.stampOn, dateMode: st.dateMode, customDate: st.customDate, dateUnderStamp: st.dateUnderStamp
            }));
            bytes = r.bytes;
          }
          const ex = evs.find(e => e.indicator === g.code && e.kind === 'evidence' && e.fileNumber === g.file);
          if (ex && st.existing === 'append') {
            MW.busy('دمج مع الشاهد الموجود ' + tag, 100 * (k + .6) / todo.length);
            const merged = await PDFK.assemble([await MW.fileBytes(ex), bytes]); bytes = merged.bytes; pages = merged.pages;
          }
          MW.busy('رفع ' + tag, 100 * (k + .8) / todo.length);
          await MW.upload({ indicator: g.code, fileNumber: g.file, kind: 'evidence', title: g.title.trim() || 'شاهد مستورد', bytes, pages,
            approvedBy: MW.cfg.approver, academicYear: st.dateMode === 'previous' ? 'previous' : 'current', notes: 'مستورد من: ' + st.file.name, keywords: 'مستورد' });
          ok++; g.include = false;
        } catch (e) { console.error(e); fails.push(g.code + '/' + g.file + ': ' + e.message); }
      }
      MW.busy(false);
      if (ok) MW.toast(`تم اعتماد ورفع ${ok} شاهدًا`, fails.length ? `تعذر ${fails.length}` : 'من الملف ' + st.file.name, fails.length ? 'warn' : 'ok');
      if (fails.length) MW.toast('شواهد لم تُرفع', fails.join(' · '), 'bad');
      evs = await MW.listEvidence(true).catch(() => evs);
      renderGroups(); onDone && onDone();
    };
  }

  window.Importer = { open, analyze, parseCode, norm };
})();
