/* ══════════════════════════════════════════════════════════════════
   تحرير صفحات الشاهد (حذف · إضافة · إعادة ترتيب بالسحب · العنوان)
   وتصدير ملف المعيار النهائي بفواصل المؤشرات الرسمية (القاعدة 11)
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const esc = MW.esc;

  // ─── محرر صفحات الشاهد ─────────────────────────────────────────
  async function editPages(ev, onDone) {
    if (!ev) return;
    MW.busy('تحميل الشاهد…', 0);
    let bytes;
    try { bytes = await MW.fileBytes(ev, f => MW.busy('تحميل الشاهد… ' + Math.round(f * 100) + '%', f * 100)); }
    catch (e) { MW.busy(false); return MW.toast('تعذر تحميل الملف', e.message, 'bad'); }
    MW.busy(false);
    const sources = [{ bytes, doc: await PDFK.openDoc(bytes) }];
    // كل عنصر = صفحة: {s: رقم المصدر, p: رقم الصفحة فيه, del}
    let items = Array.from({ length: sources[0].doc.numPages }, (_, i) => ({ s: 0, p: i + 1, del: false, id: 'o' + (i + 1) }));
    const st = { dateMode: 'today', customDate: localStorage.getItem('mw.customDate') || '', dateUnderStamp: localStorage.getItem('mw.dateUnder') === '1', stampNew: true, dirty: false };
    const m = MW.modal(`تحرير صفحات الشاهد <span class="muted num" style="font-size:14px">· ${ev.indicator} / الملف ${ev.fileNumber}</span>`, `
      <div class="ed-top">
        <div style="flex:1;min-width:260px"><label class="f" style="margin-top:0">عنوان الشاهد</label><input class="input" id="edTitle" value="${esc(ev.title)}"></div>
        <div class="st-box ed-add"><h4>إضافة أوراق جديدة</h4>
          <div class="drop" id="edDrop" style="padding:14px"><b>اسحب ملفات PDF أو صورًا</b><div class="muted" style="font-size:12.5px">تُختم بالترويسة والختم وتُضاف في آخر الشاهد، ثم رتّبها بالسحب</div></div>
          <input type="file" id="edIn" multiple accept="application/pdf,image/*,.jfif" class="hidden">
          <label class="chk"><input type="checkbox" id="edStamp" checked>ختم وتوقيع وترويسة الأوراق المضافة</label>
          ${Stamper.dateControls('ed')}
        </div>
      </div>
      <div class="st-box ed-seal" style="margin-top:12px"><h4>الختم والتوقيع على صفحات الشاهد</h4>
        ${sealHtml([['sel', 'الصفحات المحددة ☑'], ['all', 'كل صفحات الشاهد']], false)}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">
          <button class="btn sm teal" id="edSealAdd">➕ إضافة الختم والتوقيع</button><button class="btn sm" id="edSealDel">➖ إزالة الختم والتوقيع</button>
          <button class="btn sm ghost" id="edSelAll">تحديد الكل</button><button class="btn sm ghost" id="edSelNone">إلغاء التحديد</button><span class="muted num" id="edSelCnt" style="font-size:12.5px"></span></div></div>
      <p class="muted" style="margin:14px 0 10px">حدّد الصفحات بالمربع ☐ أعلاها لتطبيق الختم أو إزالته عليها ·  اسحب أي صفحة لتغيير ترتيبها · اضغط ✕ لحذفها (اضغط مرة أخرى للتراجع) · الأوراق الجديدة مميزة بإطار أخضر</p>
      <div class="pg-grid ed-grid" id="edGrid"></div>`,
      { sticky: true, headExtra: `<span class="chip num" id="edCnt"></span><button class="btn teal" id="edSave">حفظ الشاهد</button>` });
    m.el.classList.add('wide');
    const $ = id => m.el.querySelector('#' + id);
    Stamper.wireDate(m.body, 'ed', st);
    $('edStamp').onchange = e => st.stampNew = e.target.checked;
    $('edTitle').oninput = () => { st.dirty = true; };
    const thumbs = new Map();
    async function thumb(it) {
      if (thumbs.has(it.id)) return thumbs.get(it.id);
      const pr = (async () => {
        const p = await sources[it.s].doc.getPage(it.p); const v0 = p.getViewport({ scale: 1 }); const vp = p.getViewport({ scale: 220 / v0.width });
        const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; return cv;
      })();
      thumbs.set(it.id, pr); return pr;
    }
    let dragId = null;
    function render() {
      const grid = $('edGrid');
      grid.innerHTML = items.map((it, k) => `<div class="pg-th ed-th ${it.del ? 'on' : ''} ${it.added ? 'new' : ''}" draggable="true" data-id="${it.id}"><label class="ed-sel" title="تحديد الصفحة"><input type="checkbox" ${it.sel ? 'checked' : ''}></label><button class="ed-x" title="${it.del ? 'تراجع عن الحذف' : 'حذف الصفحة'}">${it.del ? '↺' : '✕'}</button><div class="pg-img"><span class="muted">…</span></div><div class="pg-n num">${k + 1}${it.added ? ' · جديدة' : it.s > 0 ? ' · معدّلة' : ''}</div></div>`).join('');
      grid.querySelectorAll('.ed-th').forEach(el => {
        const it = items.find(x => x.id === el.dataset.id);
        thumb(it).then(cv => { const box = el.querySelector('.pg-img'); if (!box) return; box.innerHTML = ''; const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); box.appendChild(c); }).catch(() => { });
        const cb = el.querySelector('.ed-sel input'); cb.onclick = e => e.stopPropagation(); cb.onchange = () => { it.sel = cb.checked; selCnt(); seal.preview(); };
        el.querySelector('.ed-x').onclick = e => { e.stopPropagation(); it.del = !it.del; st.dirty = true; render(); };
        el.ondragstart = e => { dragId = it.id; el.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.id); };
        el.ondragend = () => { el.classList.remove('drag'); grid.querySelectorAll('.over').forEach(x => x.classList.remove('over')); };
        el.ondragover = e => { e.preventDefault(); el.classList.add('over'); };
        el.ondragleave = () => el.classList.remove('over');
        el.ondrop = e => {
          e.preventDefault(); el.classList.remove('over'); if (!dragId || dragId === it.id) return;
          const from = items.findIndex(x => x.id === dragId); const [mv] = items.splice(from, 1);
          let to = items.findIndex(x => x.id === it.id); const r = el.getBoundingClientRect();
          if (e.clientX < r.left + r.width / 2) to++; // الاتجاه من اليمين لليسار: النصف الأيسر = بعدها
          items.splice(to, 0, mv); st.dirty = true; render();
        };
      });
      selCnt();
      const keep = items.filter(x => !x.del).length;
      $('edCnt').textContent = `${keep} صفحة` + (items.length - keep ? ` · حذف ${items.length - keep}` : '');
      $('edSave').disabled = !keep;
    }
    function selCnt() { const n = items.filter(x => x.sel && !x.del).length; $('edSelCnt').textContent = n ? `محدد ${n} صفحة` : 'لم تُحدَّد صفحات'; }
    const seal = sealPanel(m.el, null, { key: 'mw.editSeal', defaults: { stamp: { on: true, x: .06, y: .8, size: .2, opacity: .9 }, sign: { on: true, x: .3, y: .82, size: .16, opacity: 1 }, apply: 'sel' },
      bg: async () => { const it = items.find(x => x.sel && !x.del) || items.find(x => !x.del); if (!it) return null; const p = await sources[it.s].doc.getPage(it.p); const v0 = p.getViewport({ scale: 1 }); const vp = p.getViewport({ scale: 520 / v0.width }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: vp }).promise; return c; } });
    const targets = () => { const all = m.el.querySelector('#sApply').value === 'all'; return items.filter(x => !x.del && (all || x.sel)); };
    // يُطبَّق التحويل على نسخة من الصفحات المستهدفة، ثم تحل الصفحات الناتجة محلها في الشاهد
    async function transform(list, fn) {
      const libs = {}; const tmp = await PDFLib.PDFDocument.create();
      for (const it of list) { const L = libs[it.s] || (libs[it.s] = await PDFLib.PDFDocument.load(sources[it.s].bytes, { ignoreEncryption: true })); const [pg] = await tmp.copyPages(L, [it.p - 1]); tmp.addPage(pg); }
      const res = await fn(await tmp.save());
      const s = sources.length; sources.push({ bytes: res.bytes, doc: await PDFK.openDoc(res.bytes) });
      list.forEach((it, k) => { it.s = s; it.p = k + 1; it.id = 't' + s + '_' + k; });
      st.dirty = true; render(); seal.preview(); return res;
    }
    $('edSelAll').onclick = () => { items.forEach(x => x.sel = !x.del); render(); seal.preview(); };
    $('edSelNone').onclick = () => { items.forEach(x => x.sel = false); render(); seal.preview(); };
    $('edSealAdd').onclick = async () => {
      const list = targets(); if (!list.length) return MW.toast('حدّد الصفحات أولًا', 'أو اختر «كل صفحات الشاهد»', 'warn');
      const sc = seal.config(); if (!sc) return MW.toast('فعّل الختم أو التوقيع أو التاريخ أولًا', '', 'warn');
      MW.busy('إضافة الختم والتوقيع…');
      try { await transform(list, b => PDFK.overlayAll(b, sc)); MW.toast('أُضيف الختم والتوقيع', list.length + ' صفحة · اضغط «حفظ الشاهد» لاعتماد التعديل', 'ok'); }
      catch (e) { MW.toast('تعذر التنفيذ', e.message, 'bad'); } finally { MW.busy(false); }
    };
    $('edSealDel').onclick = async () => {
      const list = targets(); if (!list.length) return MW.toast('حدّد الصفحات أولًا', 'أو اختر «كل صفحات الشاهد»', 'warn');
      MW.busy('إزالة الختم والتوقيع…');
      try {
        const r = await transform(list, b => PDFK.stripSeal(b));
        if (r.removed) MW.toast('أُزيل الختم والتوقيع', `${r.removed} عنصر من ${list.length} صفحة · اضغط «حفظ الشاهد» لاعتماد التعديل`, 'ok');
        else MW.toast('لا يوجد ختم مضاف من البوابة على هذه الصفحات', 'الختم الموجود داخل الورقة الممسوحة نفسها جزء من الصورة ولا يمكن فصله', 'warn');
      } catch (e) { MW.toast('تعذر التنفيذ', e.message, 'bad'); } finally { MW.busy(false); }
    };
    render();
    const drop = $('edDrop'), fin = $('edIn');
    drop.onclick = () => fin.click();
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); add(e.dataTransfer.files); };
    fin.onchange = () => { add(fin.files); fin.value = ''; };
    async function add(list) {
      const files = Array.from(list || []); if (!files.length) return;
      try {
        await MW.fontsReady();
        MW.busy('تجهيز الأوراق المضافة…');
        const r = await PDFK.mergeFiles(files, (i, n, name) => MW.busy('دمج: ' + name, 100 * i / n));
        let b = r.bytes;
        const o = Stamper.defaults();
        b = (await PDFK.stampAll(b, Object.assign({}, o, {
          indicator: ev.indicator, fileNumber: ev.fileNumber, title: $('edTitle').value.trim(),
          stamp: st.stampNew ? o.stamp : { enabled: false }, sign: st.stampNew ? o.sign : { enabled: false }, header: st.stampNew, footer: st.stampNew, pageNumbers: false,
          dateMode: st.dateMode, customDate: st.customDate, dateUnderStamp: st.dateUnderStamp
        }))).bytes;
        const s = sources.length; sources.push({ bytes: b, doc: await PDFK.openDoc(b) });
        for (let i = 1; i <= r.pages; i++) items.push({ s, p: i, del: false, id: 'n' + s + '_' + i, added: true });
        st.dirty = true; render(); MW.toast(`أُضيفت ${r.pages} صفحة`, 'رتّبها بالسحب ثم احفظ', 'ok');
      } catch (e) { MW.toast('تعذر إضافة الملفات', e.message, 'bad'); }
      finally { MW.busy(false); }
    }
    $('edSave').onclick = async () => {
      const keep = items.filter(x => !x.del);
      try {
        MW.busy('إنشاء النسخة الجديدة…');
        const out = await PDFLib.PDFDocument.create(); const libs = [];
        for (const sc of sources) libs.push(await PDFLib.PDFDocument.load(sc.bytes, { ignoreEncryption: true }));
        for (const it of keep) { const [pg] = await out.copyPages(libs[it.s], [it.p - 1]); out.addPage(pg); }
        const b = await out.save({ useObjectStreams: true });
        MW.busy('رفع النسخة الجديدة…');
        await MW.upload({ indicator: ev.indicator, fileNumber: ev.fileNumber, kind: ev.kind, title: $('edTitle').value.trim() || ev.title, bytes: b, pages: keep.length,
          approvedBy: ev.approvedBy || MW.cfg.approver, academicYear: ev.academicYear === 'السابق' ? 'previous' : 'current', notes: ev.notes || '', keywords: ev.keywords || '' });
        m.close(); MW.toast('تم حفظ الشاهد', `${keep.length} صفحة`, 'ok'); onDone && onDone();
      } catch (e) { MW.toast('تعذر الحفظ', e.message, 'bad'); }
      finally { MW.busy(false); }
    };
  }

  // ─── إضافة شاهد جديد للمؤشر في الموضع الذي يحدده المستخدم ───────
  function addEvidence(ind, evs, onDone, presetFile, presetFiles, opts) {
    const slots = MW.slotsOf(ind).filter(x => x.kind === 'evidence');
    if (!slots.length) return MW.toast('لا مواضع رفع ملفات لهذا المؤشر', 'بنوده تُشاهَد يوم الزيارة أو بالإحالة', 'warn');
    const exOf = n => evs.find(e => e.indicator === ind.code && e.kind === 'evidence' && e.fileNumber === n);
    const free = slots.find(x => !exOf(x.number));
    const st = { files: [], dateMode: 'today', customDate: localStorage.getItem('mw.customDate') || '', dateUnderStamp: localStorage.getItem('mw.dateUnder') === '1', stamp: true };
    const m = MW.modal(`إضافة شاهد جديد <span class="muted num" style="font-size:14px">· المؤشر ${ind.code}</span>`, `
      <div class="drop" id="adDrop"><b>اسحب ملفات PDF أو صورًا هنا</b><div class="muted" style="font-size:13px">أو اضغط للاختيار · تُدمج بالترتيب في ملف واحد</div></div>
      <input type="file" id="adIn" multiple accept="application/pdf,image/*,.jfif" class="hidden">
      <div id="adList" class="muted" style="font-size:13px;margin-top:8px"></div>
      <label class="f">ترتيب الشاهد داخل المؤشر</label>
      <select class="input" id="adSlot">${slots.map(x => { const ex = exOf(x.number); return `<option value="${x.number}">الموضع ${x.number}${ex ? ' — فيه شاهد معتمد (' + (ex.pages || '?') + ' صفحة)' : ' — فارغ'}</option>`; }).join('')}</select>
      <div id="adPosBox" class="hidden"><label class="f">مكان الأوراق الجديدة في الشاهد الموجود</label>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select class="input" id="adPos" style="max-width:260px"><option value="end">في نهاية الشاهد</option><option value="start">في بداية الشاهد</option><option value="after">بعد الصفحة رقم…</option><option value="replace">استبدال الشاهد بالكامل</option></select>
        <input class="input num hidden" id="adAfter" style="width:90px" placeholder="رقم"></div></div>
      <label class="f">عنوان الشاهد</label><input class="input" id="adTitle" placeholder="مثال: سجل نتائج الاختبار التشخيصي">
      <label class="chk"><input type="checkbox" id="adStamp" checked>ترويسة وتذييل الأوراق (المعيار والمؤشر والتاريخ)</label>
      ${sealHtml([['all', 'كل صفحات الأوراق المضافة'], ['first', 'الصفحة الأولى فقط'], ['last', 'الصفحة الأخيرة فقط']], true)}
      ${Stamper.dateControls('ad')}
      <div style="display:flex;gap:10px;margin-top:18px"><button class="btn teal" id="adGo" disabled>اعتماد ورفع</button></div>`, {});
    const $ = id => m.el.querySelector('#' + id);
    Stamper.wireDate(m.body, 'ad', st);
    { const u = m.el.querySelector('#adDateUnder'); if (u) u.closest('label').classList.add('hidden'); const l = m.el.querySelector('#adDateMode'); if (l && l.previousElementSibling) l.previousElementSibling.textContent = 'التاريخ في تذييل الورقة'; }
    const seal = sealPanel(m.el, null, { key: 'mw.addSeal', defaults: { stamp: { on: true, x: .06, y: .8, size: .2, opacity: .9 }, sign: { on: true, x: .3, y: .82, size: .16, opacity: 1 }, apply: 'all' },
      bg: async () => { const f = st.files[0]; if (f) { try { const r = await PDFK.mergeFiles([f]); const d = await PDFK.openDoc(r.bytes); const pg = await d.getPage(1); const vp = pg.getViewport({ scale: 1.2 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: vp }).promise; return c; } catch (e) { } } return PDFK.dividerCanvas(ind, []); } });
    $('adSlot').value = String(presetFile || (free || slots[0]).number);
    const sync = () => {
      const ex = exOf(+$('adSlot').value); $('adPosBox').classList.toggle('hidden', !ex);
      $('adAfter').classList.toggle('hidden', $('adPos').value !== 'after');
      if (ex && !$('adTitle').dataset.touched) $('adTitle').value = ex.title;
      if (!ex && !$('adTitle').dataset.touched) $('adTitle').value = '';
      $('adGo').disabled = !st.files.length;
    };
    $('adSlot').onchange = sync; $('adPos').onchange = sync; $('adTitle').oninput = () => { $('adTitle').dataset.touched = '1'; };
    $('adStamp').onchange = e => st.stamp = e.target.checked;
    const drop = $('adDrop'), fin = $('adIn');
    const take = list => { st.files = st.files.concat(Array.from(list || [])); $('adList').innerHTML = st.files.map((f, i) => `${i + 1}. ${esc(f.name)}`).join('<br>'); sync(); seal.preview(); };
    drop.onclick = () => fin.click();
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files); };
    fin.onchange = () => { take(fin.files); fin.value = ''; };
    sync(); if (presetFiles && presetFiles.length) take(presetFiles);
    $('adGo').onclick = async () => {
      const n = +$('adSlot').value, ex = exOf(n), pos = ex ? $('adPos').value : 'replace';
      const title = $('adTitle').value.trim() || (ex && ex.title) || 'شاهد';
      if (MW.mode() === 'cloud' && !MW.cfg.adminToken) return MW.toast('الرفع يحتاج رمز الإدارة', 'أدخله من «الإعدادات والربط»', 'warn');
      try {
        await MW.fontsReady();
        MW.busy('دمج الملفات…');
        const r = await PDFK.mergeFiles(st.files, (i, k, name) => MW.busy('دمج: ' + name, 100 * i / k));
        const o = Stamper.defaults();
        MW.busy('الترويسة والختم…');
        let b = (await PDFK.stampAll(r.bytes, Object.assign({}, o, { indicator: ind.code, fileNumber: n, title,
          stamp: { enabled: false }, sign: { enabled: false }, header: st.stamp, footer: st.stamp, pageNumbers: st.stamp && pos === 'replace',
          dateMode: st.dateMode, customDate: st.customDate, dateUnderStamp: false }))).bytes;
        const sc = seal.config();
        if (sc) {
          MW.busy('الختم والتوقيع…'); const np = r.pages, skip = new Set();
          for (let i = 0; i < np; i++) if ((sc.apply === 'first' && i !== 0) || (sc.apply === 'last' && i !== np - 1)) skip.add(i);
          b = (await PDFK.overlayAll(b, { ...sc, skip })).bytes;
        }
        let pages = r.pages;
        if (ex && pos !== 'replace') {
          MW.busy('إدراج الأوراق في الشاهد الموجود…');
          const old = await PDFLib.PDFDocument.load(await MW.fileBytes(ex), { ignoreEncryption: true }), neu = await PDFLib.PDFDocument.load(b, { ignoreEncryption: true });
          const on = old.getPageCount(); let at = pos === 'start' ? 0 : pos === 'end' ? on : Math.min(on, Math.max(0, parseInt(String($('adAfter').value).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), 10) || 0));
          const out = await PDFLib.PDFDocument.create();
          const A = await out.copyPages(old, old.getPageIndices()), B = await out.copyPages(neu, neu.getPageIndices());
          A.slice(0, at).concat(B, A.slice(at)).forEach(p => out.addPage(p));
          b = await out.save({ useObjectStreams: true }); pages = out.getPageCount();
        }
        MW.busy('رفع الشاهد…');
        await MW.upload({ indicator: ind.code, fileNumber: n, kind: 'evidence', title, bytes: b, pages, approvedBy: MW.cfg.approver,
          academicYear: st.dateMode === 'previous' ? 'previous' : (ex && ex.academicYear === 'السابق' ? 'previous' : 'current'), notes: ex ? (ex.notes || '') : '', keywords: [ex ? (ex.keywords || '') : ''].concat(((opts && opts.driveIds) || []).map(id => 'drive:' + id)).join(' ').trim() });
        m.close(); MW.toast('تم اعتماد الشاهد', `المؤشر ${ind.code} · الموضع ${n} · ${pages} صفحة`, 'ok'); onDone && onDone();
      } catch (e) { console.error(e); MW.toast('تعذر الرفع', e.message, 'bad'); }
      finally { MW.busy(false); }
    };
  }

  // ─── لوحة الختم والتوقيع والتاريخ للتصدير النهائي (تُحفظ على الجهاز) ───
  const SEAL_KEY = 'mw.exportSeal';
  const SEAL_DEF = { stamp: { on: false, x: .06, y: .78, size: .2, opacity: .9 }, sign: { on: false, x: .3, y: .8, size: .16, opacity: 1 }, date: { on: false, x: .06, y: .955, size: .26, opacity: 1 }, dateMode: 'today', dateText: '', apply: 'all' };
  const POS = { 'أسفل يسار': [.04, .97], 'أسفل الوسط': [.5, .97], 'أسفل يمين': [.96, .97], 'أعلى يسار': [.04, .03], 'أعلى الوسط': [.5, .03], 'أعلى يمين': [.96, .03], 'الوسط': [.5, .5] };
  function sealHtml(applyOpts, open) {
    return `<details class="seal-box" ${open ? 'open' : ''}><summary>الختم والتوقيع والتاريخ على الصفحات</summary>
        <div class="seal-grid"><div class="seal-ctl">${sealRow('stamp', 'الختم')}${sealRow('sign', 'التوقيع')}${sealRow('date', 'التاريخ')}
          <div class="seal-date"><select class="input" id="sdMode"><option value="today">تاريخ اليوم (هجري وميلادي)</option><option value="hijri">تاريخ اليوم هجري فقط</option><option value="custom">تاريخ أكتبه…</option></select><input class="input hidden" id="sdText" placeholder="مثال: 1448/07/04هـ"></div>
          <label class="f">تُطبَّق على</label><select class="input" id="sApply">${applyOpts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
          <div class="muted" style="font-size:12px;margin-top:6px">اسحب العنصر في المعاينة لتغيير مكانه بدقة.</div></div>
        <div class="seal-prev" id="sPrev"></div></div></details>`;
  }
  function sealRow(k, label) {
    return `<div class="seal-row" data-k="${k}"><label class="chk"><input type="checkbox" data-f="on">${label}</label>
      <select class="input sm" data-f="pos"><option value="">المكان…</option>${Object.keys(POS).map(p => `<option>${p}</option>`).join('')}</select>
      <label class="rng">الحجم<input type="range" min="5" max="45" data-f="size"></label><label class="rng">الشفافية<input type="range" min="10" max="100" data-f="opacity"></label></div>`;
  }
  function sealPanel(root, stdOf, opt) {
    opt = opt || {}; const KEY = opt.key || SEAL_KEY;
    const st = Object.assign(JSON.parse(JSON.stringify(SEAL_DEF)), opt.defaults || {}, JSON.parse(localStorage.getItem(KEY) || '{}'));
    const a = MW.getAssets(); const src = { stamp: a.stamp, sign: a.signature };
    const $ = id => root.querySelector('#' + id); const save = () => localStorage.setItem(KEY, JSON.stringify(st));
    const dateText = () => { const d = new Date(); return st.dateMode === 'custom' ? st.dateText : st.dateMode === 'hijri' ? 'التاريخ: ' + MW.hijriNum(d) + 'هـ' : 'التاريخ: ' + MW.hijriNum(d) + 'هـ · ' + MW.greg(d); };
    // صورة الختم أو التوقيع غير موجودة على هذا الجهاز: تُرفع من هنا مباشرة، أو تُجلب من السحابة
    const NAME = { stamp: 'الختم', sign: 'التوقيع' }, gaps = {};
    function enable(k, url) {
      const g = gaps[k]; if (!g || !url) return; src[k] = url; delete gaps[k];
      g.f('on').disabled = false; g.row.title = ''; g.note.remove(); st[k].on = true; g.f('on').checked = true; upd();
    }
    function missing(row, k, f) {
      st[k].on = false; f('on').disabled = true; row.title = 'لا توجد صورة ' + NAME[k] + ' على هذا الجهاز بعد';
      const note = document.createElement('div'); note.className = 'seal-miss';
      note.innerHTML = `<span>لا توجد صورة ${NAME[k]} على هذا الجهاز بعد.</span><button type="button" class="btn sm">رفع صورة ${NAME[k]}</button><input type="file" accept="image/png,image/jpeg" hidden>`;
      const inp = note.querySelector('input'); note.querySelector('button').onclick = () => inp.click();
      inp.onchange = async () => {
        const file = inp.files[0]; if (!file) return; MW.busy('تنظيف خلفية الصورة…');
        try {
          const raw = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
          const clean = PDFK.cleanInk ? await PDFK.cleanInk(raw) : raw;
          MW.saveAssets(k === 'stamp' ? { stamp: clean } : { signature: clean });
          enable(k, clean); MW.toast('تم حفظ ' + NAME[k], 'فُعّل هنا، ويُستخدم في الشواهد القديمة والجديدة', 'ok');
        } catch (e) { MW.toast('تعذر قراءة الصورة', e.message, 'bad'); } finally { MW.busy(false); }
      };
      row.after(note); gaps[k] = { row, f, note };
    }
    root.querySelectorAll('.seal-row').forEach(row => {
      const k = row.dataset.k, it = st[k]; const f = n => row.querySelector(`[data-f="${n}"]`);
      if (k !== 'date' && !src[k]) missing(row, k, f);
      f('on').checked = it.on; f('size').value = Math.round(it.size * 100); f('opacity').value = Math.round(it.opacity * 100);
      f('on').onchange = () => { it.on = f('on').checked; upd(); };
      f('size').oninput = () => { it.size = f('size').value / 100; upd(); };
      f('opacity').oninput = () => { it.opacity = f('opacity').value / 100; upd(); };
      f('pos').onchange = () => { const p = POS[f('pos').value]; if (!p) return; const box = boxes[k]; const pw = box ? box.w : it.size, ph = box ? box.h : it.size / 2;
        it.x = Math.min(Math.max(0, p[0] - pw * p[0]), 1 - pw); it.y = Math.min(Math.max(0, p[1] - ph * p[1]), 1 - ph); f('pos').value = ''; upd(); };
    });
    $('sdMode').value = st.dateMode; $('sdText').value = st.dateText; $('sdText').classList.toggle('hidden', st.dateMode !== 'custom'); $('sApply').value = st.apply; if (!$('sApply').value) { $('sApply').selectedIndex = 0; st.apply = $('sApply').value; }
    $('sdMode').onchange = () => { st.dateMode = $('sdMode').value; $('sdText').classList.toggle('hidden', st.dateMode !== 'custom'); upd(); };
    $('sdText').oninput = () => { st.dateText = $('sdText').value.trim(); upd(); };
    $('sApply').onchange = () => { st.apply = $('sApply').value; save(); };
    // المعاينة: صفحة الغلاف مصغّرة، والعناصر قابلة للسحب
    const prev = $('sPrev'); let bg = null, boxes = {}; const imgs = {};
    async function preview() {
      if (opt.bg) { const c = await opt.bg(); if (c) { bg = c; return draw(); } }
      const s = stdOf && stdOf(); if (!s) return;
      bg = await PDFK.coverCanvas(s, { pages: 0, total: 0, pct: 0 }); draw();
    }
    async function draw() {
      if (!bg) return;
      const W = 260, H = W * bg.height / bg.width;
      prev.innerHTML = `<img src="${bg.toDataURL('image/jpeg', .6)}" style="width:${W}px;height:${H}px;display:block">`;
      prev.style.width = W + 'px'; prev.style.height = H + 'px'; boxes = {};
      for (const k of ['stamp', 'sign', 'date']) {
        const it = st[k]; if (!it.on) continue;
        let url = k === 'date' ? null : src[k]; if (k === 'date') { const t = dateText(); if (!t) continue; url = PDFK.dateCanvas(t).toDataURL(); }
        const im = imgs[url] || (imgs[url] = await PDFK.loadImg(url));
        const w = it.size * Math.min(W, H), h = w * im.height / im.width;
        boxes[k] = { w: w / W, h: h / H };
        const el = document.createElement('img'); el.src = url; el.className = 'seal-it'; el.dataset.k = k;
        Object.assign(el.style, { left: Math.min(it.x * W, W - w) + 'px', top: Math.min(it.y * H, H - h) + 'px', width: w + 'px', height: h + 'px', opacity: it.opacity });
        prev.appendChild(el);
      }
    }
    function upd() { save(); draw(); }
    prev.onpointerdown = e => {
      const el = e.target.closest('.seal-it'); if (!el) return; e.preventDefault();
      const k = el.dataset.k, r = prev.getBoundingClientRect(), ox = e.clientX - el.offsetLeft - r.left, oy = e.clientY - el.offsetTop - r.top;
      const mv = ev => { const x = Math.min(Math.max(0, ev.clientX - r.left - ox), r.width - el.offsetWidth), y = Math.min(Math.max(0, ev.clientY - r.top - oy), r.height - el.offsetHeight); el.style.left = x + 'px'; el.style.top = y + 'px'; st[k].x = x / r.width; st[k].y = y / r.height; };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); save(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };
    if (Object.keys(gaps).length && MW.mode() === 'cloud' && MW.cfg.adminToken && MW.syncSeal)
      MW.syncSeal().then(() => { const a = MW.getAssets(); enable('stamp', a.stamp); enable('sign', a.signature); }).catch(() => {});
    preview();
    return {
      preview,
      config() {
        const c = { apply: st.apply };
        if (st.stamp.on && src.stamp) c.stamp = { ...st.stamp, src: src.stamp };
        if (st.sign.on && src.sign) c.sign = { ...st.sign, src: src.sign };
        if (st.date.on && dateText()) c.date = { ...st.date, text: dateText() };
        return (c.stamp || c.sign || c.date) ? c : null;
      }
    };
  }

  // ─── تصدير ملف المعيار النهائي بالفواصل ───────────────────────
  function exportStandard(evs, preset) {
    const m = MW.modal('تصدير ملف المعيار النهائي بفواصل المؤشرات', `
      <p class="dim" style="margin-top:0">ملف PDF واحد لكل معيار: غلاف المعيار وفهرس مؤشراته بأرقام الصفحات، ثم صفحة فاصل لكل مؤشر تحمل المعيار ورقم المؤشر واسمه فقط، تليها الشواهد المعتمدة مرتبة.</p>
      <label class="f">المعيار</label>
      <select class="input" id="xStd">${MW.S.standards.map(s => `<option value="${s.number}" ${String(preset) === String(s.number) ? 'selected' : ''}>المعيار ${s.ordinal} (${s.number}): ${esc(s.title)}</option>`).join('')}<option value="all">كل المعايير (ملف لكل معيار)</option></select>
      <label class="chk"><input type="checkbox" id="xFront" checked>غلاف المعيار وفهرس المؤشرات في أول الملف</label>
      <label class="chk"><input type="checkbox" id="xDiv" checked>صفحة فاصل قبل شواهد كل مؤشر</label>
      <label class="f">تصميم الفواصل</label>${PDFK.themePicker('xTh')}
      <label class="chk"><input type="checkbox" id="xEmpty">إضافة فواصل للمؤشرات الفارغة أيضًا </label>
      <label class="chk"><input type="checkbox" id="xRef" checked>توليد بطاقة إحالة رسمية للمواضع المحالة التي لم تُعتمد لها بطاقة بعد</label>
      ${sealHtml([['all', 'كل صفحات الملف'], ['ev', 'صفحات الشواهد فقط (دون الغلاف والفهرس والفواصل)']], true)}
      <div class="muted" id="xInfo" style="font-size:13px;margin-top:12px"></div>
      <div style="display:flex;gap:10px;margin-top:18px"><button class="btn primary" id="xGo">تصدير PDF</button></div>`, {});
    const $ = id => m.el.querySelector('#' + id);
    const seal = sealPanel(m.el, () => $('xStd').value === 'all' ? MW.S.standards[0] : MW.S.standards.find(s => String(s.number) === $('xStd').value));
    const info = () => { const v = $('xStd').value; const list = evs.filter(e => v === 'all' || String(MW.byCode[e.indicator]._std.number) === v); $('xInfo').textContent = `${list.length} شاهدًا معتمدًا سيُضمَّن.`; };
    $('xStd').onchange = () => { info(); seal.preview(); }; info(); PDFK.bindThemePicker(m.el);
    $('xGo').onclick = async () => {
      const v = $('xStd').value; const stds = MW.S.standards.filter(s => v === 'all' || String(s.number) === v);
      const o = { div: $('xDiv').checked, empty: $('xEmpty').checked, ref: $('xRef').checked, front: $('xFront').checked, theme: PDFK.divTheme() };
      try {
        for (const s of stds) {
          let r = await buildStandard(s, evs, o, (msg, pct) => MW.busy(`المعيار ${s.ordinal}: ${msg}`, pct));
          if (!r) { MW.toast('لا محتوى للتصدير', 'المعيار ' + s.ordinal + ' بلا شواهد معتمدة', 'warn'); continue; }
          const sc = seal.config();
          if (sc) { MW.busy(`المعيار ${s.ordinal}: الختم والتوقيع والتاريخ…`, 98); r = await PDFK.overlayAll(r.bytes, { ...sc, skip: sc.apply === 'ev' ? r.nonEvidence : null }); }
          MW.download(r.bytes, `المعيار ${s.number} - ${s.title.slice(0, 60)}.pdf`);
          MW.toast('تم تصدير ملف المعيار ' + s.ordinal, r.pages + ' صفحة', 'ok');
        }
        m.close();
      } catch (e) { MW.toast('تعذر التصدير', e.message, 'bad'); console.error(e); }
      finally { MW.busy(false); }
    };
  }

  /** بناء ملف معيار: غلاف + فهرس + [فاصل + شواهد] لكل مؤشر */
  async function buildStandard(s, evs, o, onProgress) {
    await MW.fontsReady();
    const parts = []; const owner = []; const a = MW.getAssets();
    const list = s.indicators; let done = 0;
    for (const ind of list) {
      onProgress && onProgress(`المؤشر ${ind.code}`, 100 * done++ / list.length);
      const mine = evs.filter(e => e.indicator === ind.code).sort((x, y) => x.fileNumber - y.fileNumber);
      const refs = o.ref ? ind.referrals.filter(r => !mine.some(e => e.kind === 'referral' && e.fileNumber === r.fileSlot)) : [];
      if (!mine.length && !refs.length && !o.empty) continue;
      const genRefs = [];
      for (const r of refs) genRefs.push({ fileNumber: r.fileSlot, bytes: (await PDFK.referralCard(ind, r, { school: MW.cfg.school.name, approvedBy: MW.cfg.approver, stamp: a.stamp, signature: a.signature })).bytes, title: r.label || 'بطاقة إحالة', kind: 'referral', pages: 1 });
      const seq = mine.map(e => ({ fileNumber: e.fileNumber, ev: e, title: e.title, kind: e.kind, pages: e.pages })).concat(genRefs).sort((x, y) => x.fileNumber - y.fileNumber);
      if (o.div) { parts.push((await PDFK.dividerPage(ind, [], { theme: o.theme })).bytes); owner.push({ code: ind.code, div: true }); }
      for (const x of seq) { parts.push(x.bytes || await MW.fileBytes(x.ev)); owner.push({ code: ind.code }); }
    }
    if (!parts.length) return null;
    onProgress && onProgress('تجميع الملف…', 96);
    const front = o.front === false ? null : async counts => {
      onProgress && onProgress('الغلاف والفهرس…', 98);
      // عدد صفحات الفهرس يُعرف مسبقًا (34 مؤشرًا لكل صفحة)
      const nIdx = Math.max(1, Math.ceil(list.length / 34)); let pg = 1 + nIdx + 1;
      const by = {}; owner.forEach((w, i) => { const r = by[w.code] || (by[w.code] = { from: 0, to: 0, pages: 0 }); if (!r.from) r.from = pg; r.to = pg + counts[i] - 1; if (!w.div) r.pages += counts[i]; pg += counts[i]; });
      const rows = list.map(ind => { const r = by[ind.code] || {}; return { code: 'م' + s.number + '-ف' + ind.code.split('.')[1], title: ind.title, pages: r.pages || 0, from: r.from, to: r.to }; });
      const evPages = rows.reduce((t, r) => t + r.pages, 0);
      const withEv = rows.filter(r => r.pages).length;
      const cover = await PDFK.coverCanvas(s, { pages: evPages, total: pg - 1, pct: Math.round(100 * withEv / list.length) });
      const idx = await PDFK.indexCanvases(s, rows, { firstPage: 2 });
      return PDFK.canvasesPdf([cover].concat(idx), 'غلاف وفهرس المعيار ' + s.number);
    };
    const r = await PDFK.assemble(parts, null, front);
    // أرقام صفحات الغلاف/الفهرس والفواصل (لخيار استثنائها من الختم)
    r.nonEvidence = new Set(); for (let k = 0; k < r.frontPages; k++) r.nonEvidence.add(k);
    let at = r.frontPages; owner.forEach((w, i) => { if (w.div) r.nonEvidence.add(at); at += r.counts[i]; });
    return r;
  }

  window.Organizer = { editPages, addEvidence, exportStandard, buildStandard };
})();
