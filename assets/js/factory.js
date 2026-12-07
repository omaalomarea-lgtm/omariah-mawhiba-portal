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
    document.getElementById('overallMini').innerHTML = `<span class="muted" style="font-weight:600;font-family:var(--font);font-size:13px">الجاهزية</span><span class="gold" style="font-size:20px">${MW.fmtPct(prog.overall)}</span><span class="muted">/ 100</span>`;
    renderList(); renderMain();
  }

  function match(ind) {
    const p = prog.indicators[ind.code];
    if (filter === 'todo' && p.percent >= 100) return false;
    if (filter === 'done' && p.percent < 100) return false;
    if (filter === 'ref' && !ind.referrals.length) return false;
    if (filter === 'visit' && !ind.files.some(f => f.visitDay)) return false;
    if (filter === 'stage' && !ind.elementaryStageRule) return false;
    if (!q) return true;
    const hay = [ind.code, ind.title, ...ind.elements.map(e => e.text), ...ind.files.map(f => f.name + ' ' + f.acceptanceCondition), ...ind.notes.map(n => (n.title || '') + ' ' + n.text)].join(' ');
    return q.split(/\s+/).every(w => hay.includes(w));
  }

  function renderList() {
    const html = MW.S.standards.map(s => {
      const items = s.indicators.filter(match);
      if (!items.length) return '';
      return `<div class="fx-std"><span>المعيار ${s.ordinal}</span><small>${s.weight} درجة</small><div class="progress"><i style="width:${prog.standards[s.number]}%"></i></div><small class="num">${MW.fmtPct(prog.standards[s.number])}%</small></div>` +
        items.map(i => { const p = prog.indicators[i.code]; return `<div class="fx-item ${i.code === current ? 'on' : ''}" data-c="${i.code}"><div class="code">${i.code}</div><div class="ttl">${esc(i.title)}</div><div class="pct ${p.percent >= 100 ? 'full' : ''}">${p.done}/${p.total}</div></div>`; }).join('');
    }).join('');
    const list = document.getElementById('list');
    list.innerHTML = html || '<div class="empty" style="height:40vh">لا نتائج مطابقة</div>';
  }

  function slotRow(ind, f) {
    const isRef = !!f.referralRef;
    if (f.visitDay) return `<tr class="visit"><td class="n">${f.number}</td><td><div class="fname">${esc(f.name)}</div><div class="cond">${esc(f.acceptanceCondition)}</div></td><td class="min"><span class="chip gold">يوم الزيارة</span><div class="muted" style="margin-top:6px">${f.minimumCount && f.minimumCount !== 'يوم الزيارة' ? esc(f.minimumCount) : ''}</div></td><td>${f.provesElements.map(e => `<span class="chip">${e}</span>`).join(' ')}</td><td><span class="chip violet">${f.type === 'visit_day_inspection' ? 'معاينة' : 'حصة يحضرها الفريق'}</span></td><td class="muted" style="font-size:12.5px">لا ملف — يُشاهَد يوم الزيارة</td></tr>`;
    const kind = isRef ? 'referral' : 'evidence';
    const done = prog.isDone(ind.code, kind, f.number);
    const ev = evs.find(e => e.indicator === ind.code && e.kind === kind && e.fileNumber === f.number);
    const actions = isRef
      ? `<button class="btn sm ${done ? '' : 'teal'}" data-ref="${f.refIndex}">${done ? 'إعادة توليد البطاقة' : 'توليد بطاقة الإحالة'}</button>`
      : `<button class="btn sm ${done ? '' : 'primary'}" data-stamp="${f.number}">${done ? 'استبدال الشاهد' : 'تجهيز واعتماد'}</button>`;
    return `<tr class="${done ? 'done' : ''}"><td class="n">${f.number}</td>
      <td><div class="fname">${isRef ? '<span class="chip teal" style="margin-left:6px">إحالة</span>' : ''}${esc(f.name)}</div><div class="cond">${esc(f.acceptanceCondition)}</div>
        ${(f.definitionRef || []).map(d => `<span class="chip violet" style="margin-top:6px">${esc(d)}</span>`).join(' ')} ${f.studentNamesRequired ? '<span class="chip warn" style="margin-top:6px" title="القاعدة 12">أسماء الطلاب مطلوبة</span>' : ''}</td>
      <td class="min">${esc(f.minimumCount || '')}${f.perCoreSubject ? '<div><span class="chip" style="margin-top:6px">× 4 مواد أساسية</span></div>' : ''}</td>
      <td>${f.provesElements.map(e => `<span class="chip">${e}</span>`).join(' ')}</td>
      <td>${done ? `<span class="chip ok"><span class="dot"></span>معتمد</span><div class="muted num" style="font-size:12px;margin-top:6px">${esc(ev && (ev.hijri || '') )}</div>` : '<span class="chip bad"><span class="dot"></span>لم يُرفع</span>'}</td>
      <td><div class="acts">${actions}${ev ? `<button class="btn sm ghost" data-view="${esc(ev.id)}">عرض</button>${ev.kind === 'evidence' ? `<button class="btn sm ghost" data-pages="${esc(ev.id)}" title="حذف صفحة أو أكثر من ملف الشاهد">حذف صفحات</button>` : ''}<button class="btn sm ghost danger" data-del="${esc(ev.id)}" title="حذف الشاهد بالكامل">حذف</button>` : ''}</div></td></tr>`;
  }

  function renderMain() {
    const ind = MW.byCode[current]; const main = document.getElementById('main');
    if (!ind) { main.innerHTML = '<div class="empty">اختر مؤشرًا</div>'; return; }
    const p = prog.indicators[ind.code];
    // دمج الملفات والإحالات في جدول واحد مرتب بالأرقام (القاعدة 11)
    const rows = ind.files.map(f => ({ ...f }));
    ind.referrals.forEach((r, k) => rows.push({ number: r.fileSlot, name: r.label || 'بطاقة إحالة', acceptanceCondition: r.text, minimumCount: r.optional ? 'اختيارية' : 'بطاقة واحدة', provesElements: r.provesElement ? [r.provesElement] : [], referralRef: r, refIndex: k }));
    rows.sort((a, b) => a.number - b.number);
    const visitN = ind.files.filter(f => f.visitDay).length;
    main.innerHTML = `
      <div class="card fx-hero">
        <div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="chip gold">المعيار ${ind._std.ordinal}: ${esc(ind._std.title)}</span><span class="chip">${ind._std.weight} درجة للمعيار</span><span class="chip">صفحة ${ind.guidePage} في الدليل</span></div>
          <h2><span class="teal num">${ind.code}</span> — ${esc(ind.title)}</h2>
          <div class="meta"><span class="chip teal">${ind.elements.length} عناصر</span><span class="chip">${p.total} موضع رفع</span>${visitN ? `<span class="chip gold">${visitN} بند يوم الزيارة</span>` : ''}${ind.referrals.length ? `<span class="chip teal">${ind.referrals.length} إحالة</span>` : ''}<span class="chip" dir="ltr">📁 ${esc(ind.drivePath)}</span></div>
          ${ind.elementaryStageRule ? `<div class="stage-rule"><span>🎓</span><div>قاعدة المرحلة الابتدائية: ${esc(ind.elementaryStageRule)}</div></div>` : ''}
          ${ind.alerts.map(a => `<div class="stage-rule" style="background:rgba(242,184,75,.1);border-color:rgba(242,184,75,.35);color:var(--warn-t)"><span>⚠️</span><div>${esc(a)}</div></div>`).join('')}
        </div>
        <div style="text-align:center">${MW.ring(p.percent, 132, 11)}<div class="muted" style="font-size:13px;margin-top:6px">${p.done} من ${p.total} معتمد</div></div>
      </div>
      <div class="sec"><h3>العناصر</h3><span class="line"></span></div>
      <div class="elements">${ind.elements.map(e => `<div class="element"><div class="n">${e.number}</div><div><p>${esc(e.text)}</p>${e.provenBy.map(b => `<span class="chip ${b.startsWith('إحالة') ? 'teal' : ''}">${esc(b)}</span>`).join(' ')}</div></div>`).join('')}</div>
      <div class="sec"><h3>ملفات المؤشر وشروط قبولها</h3><span class="line"></span><span class="muted" style="font-size:12.5px">العدد حدٌّ أدنى (القاعدة 2) · الشروط مجتمعة (القاعدة 3)</span></div>
      <div class="card" style="padding:6px 8px"><table class="t slots"><thead><tr><th>#</th><th>الملف وشرط القبول</th><th>العدد الأدنى</th><th>العناصر</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map(f => slotRow(ind, f)).join('')}</tbody></table></div>
      ${ind.notes.length ? `<div class="sec"><h3>التوضيحات والتنبيهات الملزمة</h3><span class="line"></span></div><div class="notes">${ind.notes.map(n => `<div class="note ${n.isReferral ? 'ref' : ''}">${n.title ? `<b>${esc(n.title)}:</b> ` : ''}${esc(n.text)}</div>`).join('')}</div>` : ''}`;
    const r = main.querySelector('.ring .val'); r.innerHTML = `<div><div class="num" style="font-size:28px">${Math.round(p.percent)}<small style="font-size:14px">%</small></div></div>`;
    MW.animateRings(main);
    main.querySelectorAll('[data-stamp]').forEach(b => b.onclick = () => {
      const n = +b.dataset.stamp; const slot = MW.slotsOf(ind).find(s => s.kind === 'evidence' && s.number === n);
      Stamper.open(ind, slot, refresh);
    });
    main.querySelectorAll('[data-ref]').forEach(b => b.onclick = () => Stamper.referral(ind, ind.referrals[+b.dataset.ref], refresh));
    main.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewEvidence(evs.find(e => e.id === b.dataset.view)));
    main.querySelectorAll('[data-pages]').forEach(b => b.onclick = () => deletePages(evs.find(e => e.id === b.dataset.pages)));
    main.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteWhole(evs.find(e => e.id === b.dataset.del)));
    main.scrollTop = 0;
    // تحميل مسبق صامت لشواهد هذا المؤشر حتى يُفتح «عرض» فورًا
    if (MW.mode() === 'cloud') MW.prefetch(evs.filter(e => e.indicator === ind.code));
  }

  async function loadBytes(ev) {
    MW.busy('تحميل الشاهد…', 0);
    try { return await MW.fileBytes(ev, f => MW.busy('تحميل الشاهد… ' + Math.round(f * 100) + '%', f * 100)); }
    finally { MW.busy(false); }
  }

  async function viewEvidence(ev) {
    const m = MW.modal(`${esc(ev.title)} <span class="muted num" style="font-size:14px">· ${ev.indicator} / ${ev.fileNumber}</span>`, '<div style="height:76vh" id="vv"></div>',
      { headExtra: `${ev.kind === 'evidence' ? '<button class="btn sm ghost" id="pgDel">حذف صفحات</button>' : ''}<button class="btn sm ghost danger" id="del">حذف الشاهد</button>` });
    const v = PDFK.Viewer(m.body.querySelector('#vv'));
    try { await v.open(await loadBytes(ev)); } catch (e) { MW.toast('تعذر فتح الملف', e.message, 'bad'); }
    const pd = m.el.querySelector('#pgDel'); if (pd) pd.onclick = () => { m.close(); deletePages(ev); };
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

  async function deletePages(ev) {
    if (!ev) return;
    let bytes; try { bytes = await loadBytes(ev); } catch (e) { return MW.toast('تعذر تحميل الملف', e.message, 'bad'); }
    const doc = await PDFK.openDoc(bytes); const n = doc.numPages; const sel = new Set();
    const m = MW.modal(`حذف صفحات من الشاهد <span class="muted num" style="font-size:14px">· ${ev.indicator} / ${ev.fileNumber} · ${n} صفحة</span>`,
      `<p class="muted" style="margin:0 0 14px">اضغط على الصفحات المراد حذفها، ثم احفظ. تُرفع نسخة جديدة بدل الحالية مع الحفاظ على الختم والتوقيع والترويسة.</p>
       <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap"><input class="input" id="rng" style="max-width:260px" placeholder="أو اكتب الأرقام: 3، 5-7"><button class="btn sm" id="rngApply">تحديد</button><button class="btn sm ghost" id="clr">إلغاء التحديد</button></div>
       <div class="pg-grid" id="grid">${Array.from({ length: n }, (_, i) => `<div class="pg-th" data-p="${i + 1}"><div class="pg-img"><span class="muted">…</span></div><div class="pg-n num">${i + 1}</div></div>`).join('')}</div>`,
      { headExtra: `<span class="chip bad num" id="cnt">0 محددة</span><button class="btn sm danger-solid" id="save" disabled>حذف المحدد وحفظ</button>` });
    const grid = m.body.querySelector('#grid'), cnt = m.el.querySelector('#cnt'), save = m.el.querySelector('#save');
    const upd = () => { grid.querySelectorAll('.pg-th').forEach(t => t.classList.toggle('on', sel.has(+t.dataset.p))); cnt.textContent = sel.size + ' محددة'; save.disabled = !sel.size || sel.size >= n; save.title = sel.size >= n ? 'لا يمكن حذف كل الصفحات؛ استخدم «حذف الشاهد»' : ''; };
    grid.onclick = e => { const t = e.target.closest('.pg-th'); if (!t) return; const p = +t.dataset.p; sel.has(p) ? sel.delete(p) : sel.add(p); upd(); };
    m.body.querySelector('#clr').onclick = () => { sel.clear(); upd(); };
    m.body.querySelector('#rngApply').onclick = () => {
      m.body.querySelector('#rng').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).split(/[,،\s]+/).forEach(part => {
        const r = part.split(/[-–]/).map(Number); if (!r[0]) return; const a = Math.max(1, r[0]), b = Math.min(n, r[1] || r[0]); for (let i = a; i <= b; i++) sel.add(i);
      }); upd();
    };
    // صور مصغّرة كسولة: تُرسم الصفحة عند ظهورها فقط
    const io = new IntersectionObserver(entries => entries.forEach(async en => {
      if (!en.isIntersecting) return; io.unobserve(en.target);
      const p = await doc.getPage(+en.target.dataset.p); const base = p.getViewport({ scale: 1 }); const sc = 300 / base.width;
      const vp = p.getViewport({ scale: sc }); const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      const box = en.target.querySelector('.pg-img'); box.innerHTML = ''; box.appendChild(cv);
    }), { root: m.el, rootMargin: '300px' });
    grid.querySelectorAll('.pg-th').forEach(t => io.observe(t));
    save.onclick = async () => {
      const keep = n - sel.size;
      const yes = await confirmBox('تأكيد حذف الصفحات', `ستُحذف <b class="num">${sel.size}</b> صفحة (${[...sel].sort((a, b) => a - b).join('، ')}) ويبقى <b class="num">${keep}</b>. تحل النسخة الجديدة محل الحالية، وتبقى الحالية في Drive بحالة «مستبدل».`, 'حذف وحفظ');
      if (!yes) return;
      MW.busy('جارٍ إنشاء النسخة الجديدة…');
      try {
        const pdf = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        [...sel].sort((a, b) => b - a).forEach(p => pdf.removePage(p - 1));
        const out = await pdf.save({ useObjectStreams: true });
        MW.busy('جارٍ رفع النسخة الجديدة…');
        await MW.upload({ indicator: ev.indicator, fileNumber: ev.fileNumber, kind: ev.kind, title: ev.title, bytes: out, pages: keep,
          approvedBy: ev.approvedBy || MW.cfg.approver, academicYear: ev.academicYear === 'السابق' ? 'previous' : 'current', notes: ev.notes || '', keywords: ev.keywords || '' });
        io.disconnect(); m.close(); MW.toast('تم حذف الصفحات وحفظ الشاهد', `بقي ${keep} صفحة`, 'ok'); refresh();
      } catch (e) { MW.toast('تعذر الحفظ', e.message, 'bad'); }
      finally { MW.busy(false); }
    };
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

  document.getElementById('list').onclick = e => { const it = e.target.closest('.fx-item'); if (!it) return; current = it.dataset.c; history.replaceState(null, '', '#' + current); renderList(); renderMain(); };
  document.getElementById('q').oninput = e => { q = e.target.value.trim(); renderList(); };
  document.getElementById('filters').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; document.querySelectorAll('#filters .chip').forEach(c => c.classList.toggle('on', c === b)); renderList(); };
  document.getElementById('btnSettings').onclick = () => Settings.open();
  document.getElementById('btnRules').onclick = rulesModal;
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (MW.byCode[h] && h !== current) { current = h; renderList(); renderMain(); } });
  refresh();
})();
