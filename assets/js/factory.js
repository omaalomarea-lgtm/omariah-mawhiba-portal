/* لوحة إدارة وتوثيق الشواهد — مستكشف المعايير الذكي */
(function () {
  'use strict';
  const esc = MW.esc;
  let evs = [], prog = null, current = location.hash.slice(1) || '1.1', filter = 'all', q = '';

  async function refresh() {
    try { evs = await MW.listEvidence(true); }
    catch (e) { evs = []; MW.toast('تعذر جلب الشواهد من السحابة', e.message, 'bad'); }
    prog = MW.computeProgress(evs);
    document.getElementById('modePill').innerHTML = MW.modePill();
    const withEv = new Set(evs.map(e => e.indicator)).size;
    document.getElementById('overallMini').innerHTML = `<span class="muted" style="font-weight:600;font-family:var(--font);font-size:13px">مؤشرات بشواهد</span><span class="gold num" style="font-size:20px">${withEv}</span><span class="muted num">/ ${MW.indicators.length}</span>`;
    renderList(); renderMain();
  }

  const evOf = code => evs.filter(e => e.indicator === code).sort((a, b) => a.fileNumber - b.fileNumber);
  function match(ind) {
    const n = evOf(ind.code).length;
    if (filter === 'has' && !n) return false;
    if (filter === 'none' && n) return false;
    if (!q) return true;
    return q.split(/\s+/).every(w => (ind.code + ' ' + ind.title).includes(w));
  }

  const curStd = () => (MW.byCode[current] || MW.indicators[0])._std;
  function renderTiles() {
    const cs = curStd();
    document.getElementById('tiles').innerHTML = MW.S.standards.map(s => {
      const withEv = s.indicators.filter(i => evOf(i.code).length).length, n = evs.filter(e => String(e.indicator).split('.')[0] === String(s.number)).length;
      return `<button class="std-tile ${s === cs ? 'on' : ''}" data-std="${s.number}" title="${esc(s.title)}"><span class="ic num">${s.number}</span><span class="t">${esc(s.title)}</span>
        <span class="s num">${withEv}/${s.indicators.length} مؤشر · ${n} شاهد</span><span class="progress"><i style="width:${100 * withEv / s.indicators.length}%"></i></span></button>`;
    }).join('');
  }
  function renderStdHead() {
    const s = curStd(); const withEv = s.indicators.filter(i => evOf(i.code).length).length;
    const box = document.getElementById('stdHead');
    box.innerHTML = `<div class="hd"><span class="ic num">${s.number}</span><div><div class="muted" style="font-size:12.5px">المعيار ${s.ordinal}</div><h3>${esc(s.title)}</h3></div></div>
      <div class="muted num" style="font-size:12.5px;margin-top:8px">${s.indicators.length} مؤشرًا · ${withEv} بشواهد · ${evs.filter(e => String(e.indicator).split('.')[0] === String(s.number)).length} شاهد</div>
      <div class="tools">
        <button class="im-hero" id="stdImport"><span class="ic">📥</span><span><b>استيراد ملف المعيار ${s.ordinal} وتفكيكه</b><small>يُسكَّن على مؤشراته حسب فهرس الملف</small></span></button>
        <button class="btn sm" id="stdFront">الغلاف والفهرس</button><button class="btn sm" id="stdExport">تصدير ملف المعيار</button><button class="btn sm" id="stdShow">عرضه في بوابة اللجنة</button><button class="btn sm" id="stdDrive" title="ملفات وُضعت يدويًا في مجلدات Drive ولم تُسجَّل في البوابة">📂 ملفات Drive غير المسجلة</button>
      </div>`;
    box.querySelector('#stdImport').onclick = () => Importer.open(evs, refresh, { std: s.number });
    box.querySelector('#stdFront').onclick = async () => {
      MW.busy('إنشاء الغلاف والفهرس…');
      try {
        const f = PDFK.frontRows(s, evs); const cvs = [await PDFK.coverCanvas(s, f.stats)].concat(await PDFK.indexCanvases(s, f.rows));
        MW.modal('غلاف وفهرس المعيار ' + s.number, `<p class="dim" style="margin-top:0">يُضاف تلقائيًا في أول ملف المعيار عند التصدير، وأرقام الصفحات تُحسب من الملف الفعلي.</p><div class="front-prev">${cvs.map(c => `<img src="${c.toDataURL('image/jpeg', .85)}">`).join('')}</div>`);
      } finally { MW.busy(false); }
    };
    box.querySelector('#stdExport').onclick = () => Organizer.exportStandard(evs, s.number);
    box.querySelector('#stdDrive').onclick = () => window.DriveImport && DriveImport.open(s, evs, refresh);
    box.querySelector('#stdShow').onclick = () => window.open('showcase.html#evidence', '_blank');
  }
  function renderList() {
    renderTiles(); renderStdHead();
    const s = curStd(); const items = s.indicators.filter(match);
    const list = document.getElementById('list');
    list.innerHTML = items.map(i => { const n = evOf(i.code).length; return `<div class="fx-item ${i.code === current ? 'on' : ''} ${n ? '' : 'empty'}" data-c="${i.code}"><div class="code">${i.code}</div><div class="ttl">${esc(i.title)}</div><div class="pct ${n ? 'full' : ''} num">${n ? n + ' شاهد' : 'بلا شواهد'}</div></div>`; }).join('')
      || '<div class="empty" style="padding:30px;grid-column:1/-1">لا نتائج مطابقة</div>';
  }

  // ─── صفحة المؤشر: اسم المعيار والمؤشر وشواهده فقط ───
  const thumbs = new Map();
  async function thumbOf(ev) {
    if (thumbs.has(ev.id)) return thumbs.get(ev.id);
    const pr = (async () => {
      const d = await PDFK.openDoc(await MW.fileBytes(ev)); const p = await d.getPage(1);
      const v0 = p.getViewport({ scale: 1 }); const vp = p.getViewport({ scale: 260 / v0.width });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; const url = cv.toDataURL('image/jpeg', .8); d.destroy && d.destroy(); return url;
    })();
    thumbs.set(ev.id, pr); pr.catch(() => thumbs.delete(ev.id)); return pr;
  }

  function renderMain() {
    const ind = MW.byCode[current]; const main = document.getElementById('main');
    if (!ind) { main.innerHTML = '<div class="empty">اختر مؤشرًا</div>'; return; }
    const mine = evOf(ind.code); const pages = mine.reduce((a, e) => a + (+e.pages || 0), 0);
    main.innerHTML = `
      <div class="card fx-hero">
        <div>
          <span class="chip gold">المعيار ${ind._std.ordinal}: ${esc(ind._std.title)}</span>
          <h2><span class="teal num">${ind.code}</span> — ${esc(ind.title)}</h2>
          <div class="meta"><span class="chip ${mine.length ? 'ok' : ''} num">${mine.length} شاهد</span>${pages ? `<span class="chip num">${pages} صفحة</span>` : ''}</div>
        </div>
        <div class="fx-acts"><button class="btn teal" id="addInd">+ إضافة شاهد</button><button class="btn sm" id="dvInd">معاينة فاصل المؤشر</button><button class="btn sm" id="xInd">تصدير ملف المعيار</button>${mine.length ? '<button class="btn sm ghost danger" id="clrInd">حذف كل شواهد المؤشر</button>' : ''}</div>
      </div>
      <div class="drop fx-drop" id="fxDrop"><b>اسحب ملفات PDF أو صورًا هنا لإضافتها شاهدًا لهذا المؤشر</b><div class="muted" style="font-size:13px">أو اضغط للاختيار · تختار بعدها ترتيبه ومكانه</div></div>
      <input type="file" id="fxIn" multiple accept="application/pdf,image/*,.jfif" class="hidden">
      <div class="sec"><h3>شواهد المؤشر</h3><span class="line"></span></div>
      ${mine.length ? `<div class="ev-cards">${mine.map((e, k) => `<div class="card ev-card" data-id="${esc(e.id)}">
          <div class="ev-th" data-view="${esc(e.id)}" title="عرض الشاهد"><span class="muted">…</span></div>
          <div class="ev-b"><div class="ev-t"><span class="num teal">${String(k + 1).padStart(2, '0')}</span> ${esc(e.title)}</div>
            <div class="muted num" style="font-size:12.5px">${e.kind === 'referral' ? 'بطاقة إحالة · ' : ''}${e.pages ? e.pages + ' صفحة · ' : ''}${esc(e.hijri || '')}${e.academicYear === 'السابق' ? ' · من العام الدراسي السابق' : ''}</div>
            <div class="acts"><button class="btn sm ghost" data-view="${esc(e.id)}">عرض</button>${e.kind === 'evidence' ? `<button class="btn sm ghost" data-pages="${esc(e.id)}">تحرير الصفحات</button>` : ''}<button class="btn sm ghost danger" data-del="${esc(e.id)}">حذف</button></div></div></div>`).join('')}</div>`
        : '<div class="card empty" style="padding:34px;text-align:center">لا شواهد لهذا المؤشر بعد — استورد ملف المعيار من «استيراد وتفكيك ملفات PDF السابقة» أو أضف شاهدًا.</div>'}`;
    const byId = id => evs.find(e => e.id === id);
    main.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewEvidence(byId(b.dataset.view)));
    main.querySelectorAll('[data-pages]').forEach(b => b.onclick = () => Organizer.editPages(byId(b.dataset.pages), refresh));
    main.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteWhole(byId(b.dataset.del)));
    main.querySelector('#addInd').onclick = () => Organizer.addEvidence(ind, evs, refresh);
    main.querySelector('#xInd').onclick = () => Organizer.exportStandard(evs, ind._std.number);
    main.querySelector('#dvInd').onclick = async () => {
      MW.busy('إنشاء صفحة الفاصل…');
      try {
        const cv = await PDFK.dividerCanvas(ind, []);
        const m = MW.modal('صفحة فاصل المؤشر ' + ind.code + ' · اختر التصميم', `<div class="dv-wrap"><div>${PDFK.themePicker('dvTh')}<p class="dim" style="font-size:12.5px">التصميم المختار يُطبَّق على كل الفواصل في التصدير وفي شاشة العرض على اللجنة على هذا الجهاز.</p></div><div class="ref-preview"><img id="dvImg" src="${cv.toDataURL('image/jpeg', .85)}" style="max-height:74vh;display:block;margin:auto"></div></div>`);
        PDFK.bindThemePicker(m.el, async () => { const c = await PDFK.dividerCanvas(ind, []); m.el.querySelector('#dvImg').src = c.toDataURL('image/jpeg', .85); });
      } finally { MW.busy(false); }
    };
    const ci = main.querySelector('#clrInd'); if (ci) ci.onclick = () => clearIndicator(ind);
    const drop = main.querySelector('#fxDrop'), fin = main.querySelector('#fxIn');
    drop.onclick = () => fin.click();
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) Organizer.addEvidence(ind, evs, refresh, null, e.dataTransfer.files); };
    fin.onchange = () => { if (fin.files.length) Organizer.addEvidence(ind, evs, refresh, null, Array.from(fin.files)); fin.value = ''; };
    // صور مصغّرة للصفحة الأولى من كل شاهد (بالتتابع حتى لا يثقل الجهاز)
    (async () => {
      for (const e of mine) {
        const box = main.querySelector(`.ev-card[data-id="${CSS.escape(e.id)}"] .ev-th`); if (!box || current !== ind.code) return;
        try { const url = await thumbOf(e); if (box.isConnected) box.innerHTML = `<img src="${url}" alt="">`; } catch (err) { if (box.isConnected) box.innerHTML = '<span class="muted">PDF</span>'; }
      }
    })();
  }

  async function loadBytes(ev) {
    MW.busy('تحميل الشاهد…', 0);
    try { return await MW.fileBytes(ev, f => MW.busy('تحميل الشاهد… ' + Math.round(f * 100) + '%', f * 100)); }
    finally { MW.busy(false); }
  }

  async function viewEvidence(ev) {
    const m = MW.modal(`${esc(ev.title)} <span class="muted num" style="font-size:14px">· ${ev.indicator} / ${ev.fileNumber}</span>`, '<div style="height:76vh" id="vv"></div>',
      { headExtra: `${ev.kind === 'evidence' ? '<button class="btn sm ghost" id="pgDel">تحرير الصفحات</button>' : ''}<button class="btn sm ghost danger" id="del">حذف الشاهد</button>` });
    const v = PDFK.Viewer(m.body.querySelector('#vv'));
    try { await v.open(await loadBytes(ev)); } catch (e) { MW.toast('تعذر فتح الملف', e.message, 'bad'); }
    const pd = m.el.querySelector('#pgDel'); if (pd) pd.onclick = () => { m.close(); Organizer.editPages(ev, refresh); };
    m.el.querySelector('#del').onclick = async () => { if (await deleteWhole(ev)) m.close(); };
  }

  function confirmBox(title, html, okLabel) {
    return new Promise(res => {
      let ok = false;
      const m = MW.modal(title, `<div style="font-size:15px;line-height:1.9">${html}</div><div style="display:flex;gap:10px;justify-content:flex-start;margin-top:22px"><button class="btn danger-solid" id="ok">${okLabel}</button><button class="btn" id="no">إلغاء</button></div>`, { narrow: true, onClose: () => res(ok) });
      m.el.querySelector('#ok').onclick = () => { ok = true; m.close(); };
      m.el.querySelector('#no').onclick = () => m.close();
    });
  }

  async function deleteWhole(ev) {
    if (!ev) return false;
    const yes = await confirmBox('حذف الشاهد بالكامل', `سيُحذف الشاهد <b>«${esc(ev.title)}»</b> من المؤشر <b class="num">${ev.indicator}</b> / الملف <b class="num">${ev.fileNumber}</b>، ويعود الموضع إلى «لم يُرفع».<div class="muted" style="font-size:13px;margin-top:8px">ينتقل الملف إلى سلة المهملات في Google Drive، ويمكن استرجاعه منها خلال 30 يومًا.</div>`, 'حذف الشاهد');
    if (!yes) return false;
    MW.busy('جارٍ الحذف…');
    try { await MW.deleteEvidence(ev.id); MW.toast('تم حذف الشاهد', ev.indicator + ' / الملف ' + ev.fileNumber, 'ok'); await refresh(); return true; }
    catch (e) { MW.toast('تعذر الحذف', e.message, 'bad'); return false; }
    finally { MW.busy(false); }
  }

  async function clearIndicator(ind) {
    const mine = evs.filter(e => e.indicator === ind.code); if (!mine.length) return;
    const yes = await confirmBox('حذف كل شواهد المؤشر', `ستُحذف <b class="num">${mine.length}</b> شواهد من المؤشر <b class="num">${ind.code}</b> (الملفات وبطاقات الإحالة)، وتعود مواضعه كلها إلى «لم يُرفع».<div class="muted" style="font-size:13px;margin-top:8px">تنتقل الملفات إلى سلة المهملات في Google Drive، ويمكن استرجاعها منها خلال 30 يومًا.</div>`, 'حذف كل الشواهد');
    if (!yes) return;
    let ok = 0;
    try { for (const ev of mine) { MW.busy(`حذف ${ok + 1} من ${mine.length}…`, 100 * ok / mine.length); await MW.deleteEvidence(ev.id); ok++; } MW.toast('تم حذف شواهد المؤشر', ind.code + ' · ' + ok + ' شاهد', 'ok'); }
    catch (e) { MW.toast('تعذر حذف بعض الشواهد', `حُذف ${ok} من ${mine.length}: ${e.message}`, 'bad'); }
    finally { MW.busy(false); await refresh(); }
  }

  function rulesModal() {
    MW.modal('القواعد الملزمة الثلاث عشرة — الدليل الاسترشادي', `<ol class="rules">${MW.S.rules.map(r => `<li><b>${esc(r.title)}:</b> ${esc(r.text)}</li>`).join('')}</ol>
      <hr class="sep"><h3 style="font-family:var(--display)">كيف يطبّقها النظام</h3><ul class="dim" style="line-height:2">
      <li>القاعدة 7: خيار «من العام الدراسي السابق» يُكتب على الملف وفي اسمه داخل Drive.</li>
      <li>القاعدة 8: الترويسة باسم المدرسة، والتذييل بتاريخ الاعتماد واسم المعتمِد، والختم والتوقيع على الصفحات.</li>
      <li>القاعدة 11: مجلد لكل معيار، وداخله مجلد لكل مؤشر، والملفات مرقمة بأرقام الجدول، وتُعرض كاملة في العارض المدمج.</li>
      <li>القاعدة 12: الملفات التي يشترط جدولها الأسماء موسومة «أسماء الطلاب مطلوبة»، ولا يُخفي النظام أي اسم.</li>
      <li>القاعدة 10: ما لا يُرفع ويُعتمد قبل الزيارة يظهر «لم يُرفع» ولا يُحتسب في الجاهزية.</li></ul>`);
  }

  document.getElementById('list').onclick = e => { const it = e.target.closest('.fx-item'); if (!it) return; current = it.dataset.c; history.replaceState(null, '', '#' + current); renderList(); renderMain(); document.getElementById('main').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  document.getElementById('q').oninput = e => { q = e.target.value.trim(); renderList(); };
  document.getElementById('filters').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; document.querySelectorAll('#filters .chip').forEach(c => c.classList.toggle('on', c === b)); renderList(); };
  document.getElementById('btnSettings').onclick = () => Settings.open();
  document.getElementById('tiles').onclick = e => {
    const t = e.target.closest('[data-std]'); if (!t) return; document.getElementById('fxScroll').scrollTop = 0;
    const s = MW.S.standards.find(x => String(x.number) === t.dataset.std); if (!s || s === curStd()) return;
    current = s.indicators[0].code; history.replaceState(null, '', '#' + current); renderList(); renderMain();
  };
  document.getElementById('btnRules').onclick = rulesModal;
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (MW.byCode[h] && h !== current) { current = h; renderList(); renderMain(); } });
  refresh();
})();
