/* بوابة العرض التنفيذية للجنة الزائرة */
(function () {
  'use strict';
  const esc = MW.esc, S = MW.S;
  const view = document.getElementById('view');
  const SUBJECT_COLORS = { 'لغتي': '#20b8ac', 'الرياضيات': '#c8a55f', 'العلوم': '#8b6cff', 'اللغة الإنجليزية': '#3b82f6' };
  const ICONS = { award: '🏆', robot: '🤖', star: '🌟', medal: '🥇' };
  let evs = [], prog = null, visits = [], removedTeachers = [], current = 'welcome', evState = { std: 'all', q: '', sel: null, viewer: null };

  async function load() {
    try { evs = await MW.listEvidence(true); } catch (e) { evs = []; MW.toast('تعذر جلب الشواهد', e.message, 'bad'); }
    prog = MW.computeProgress(evs);
    const allVisits = await MW.getVisits();
    // المعلم المحذوف من جدول الزيارات يُعلَّم «محذوف» في حالة الجاهزية ويُخفى (قابل للاستعادة)
    visits = allVisits.filter(t => t.status !== REMOVED); removedTeachers = allVisits.filter(t => t.status === REMOVED);
    document.getElementById('modePill').innerHTML = MW.modePill();
    document.getElementById('topName').textContent = MW.cfg.school.name;
  }

  function go(v, opts) {
    current = v; document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    history.replaceState(null, '', '#' + v);
    if (evState.viewer) { evState.viewer.destroy(); evState.viewer = null; }
    view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    ({ welcome, cockpit, school, visits: visitsView, evidence })[v](opts || {});
    window.scrollTo({ top: 0 });
  }

  // ─── الترحيب ───
  function welcome() {
    const vd = S.visit; const [y, m, d] = vd.dateHijri.split('/').map(Number);
    const target = MW.fromHijri(y, m, d); const days = target ? Math.ceil((target - new Date()) / 864e5) : null;
    view.innerHTML = `<section class="welcome">
      <div>
        <div class="logos"><div class="lc"><img src="${BRAND.mawhiba}" alt="موهبة"></div><div class="lc"><img src="${BRAND.omariah}" alt="مدارس العمرية الأهلية"></div><div class="lc"><img src="${BRAND.award}" alt="جائزة التعليم للتميز"></div></div>
        <div class="eyebrow gold" style="font-weight:800;margin-bottom:8px">أهلًا وسهلًا بوفد مؤسسة الملك عبدالعزيز ورجاله للموهبة والإبداع</div>
        <h1>${esc(MW.cfg.school.name)}<br><span class="g">جاهزون لشراكة ترعى الموهبة</span></h1>
        <p class="lead">${esc(MW.cfg.school.tagline)} — ملف متكامل لمعايير فصول الشراكة الثمانية، موثّق ومختوم ومُرتّب وفق الدليل الاسترشادي للزيارات الميدانية، ومعروض كاملًا في هذه البوابة.</p>
        <div class="facts">
          <div class="fact"><b class="num">8</b><span>معايير</span></div><div class="fact"><b class="num">101</b><span>مؤشر</span></div>
          <div class="fact"><b class="num">${evs.length}</b><span>شاهد معتمد</span></div><div class="fact"><b class="num">12</b><span>معلمًا للزيارات الصفية</span></div>
        </div>
        <div class="countdown">📅 الزيارة الميدانية: يوم ${esc(vd.day)} ${esc(vd.dateHijri)}هـ${target ? ' · ' + MW.greg(target) : ''}${days != null && days > 0 ? ` · بعد <span class="num">${days}</span> يومًا` : days === 0 ? ' · اليوم' : ''}</div>
      </div>
      <div class="card gauge-card">
        <div class="eyebrow gold" style="font-weight:800">نسبة الجاهزية الإجمالية</div>
        <div style="margin:18px 0">${MW.ring(prog.overall, 300, 18)}</div>
        <div class="label">من 100 درجة · محسوبة بأوزان المعايير الثمانية</div>
        <div style="margin-top:22px"><button class="btn primary" data-go="cockpit">استعراض لوحة القيادة ←</button> <button class="btn" data-go="evidence">تصفح الشواهد</button></div>
      </div></section>`;
    view.querySelector('.ring .val').innerHTML = `<div><div class="big-score num"><span id="ov">0</span><small> / 100</small></div></div>`;
    MW.animateRings(view); MW.countUp(view.querySelector('#ov'), prog.overall, 1800, 1);
  }

  // ─── لوحة القيادة ───
  function cockpit() {
    const done = prog.doneSlots, total = prog.totalSlots;
    const visitItems = MW.indicators.reduce((a, i) => a + i.files.filter(f => f.visitDay).length, 0);
    const fullInd = MW.indicators.filter(i => prog.indicators[i.code].percent >= 100).length;
    view.innerHTML = `<div class="view-title"><div><div class="eyebrow">Executive Cockpit</div><h2>لوحة القيادة التنفيذية</h2></div><span style="flex:1"></span><span class="muted">آخر تحديث: ${MW.hijri(new Date())} · ${new Date().toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="cockpit-top">
        <div class="card" style="padding:26px;text-align:center">${MW.ring(prog.overall, 230, 16)}<div class="muted" style="margin-top:10px;font-weight:700">الجاهزية الإجمالية من 100</div></div>
        <div class="kpis">
          <div class="card kpi"><div class="v gold num" data-c="${prog.evidencePages}">0</div><div class="k">صفحة شواهد معتمدة · ${prog.evidenceCount} ملف شاهد</div><div class="progress" style="margin-top:12px"><i style="width:${fullInd / 1.01}%"></i></div></div>
          <div class="card kpi"><div class="v teal num" data-c="${fullInd}">0</div><div class="k">مؤشر مكتمل بشواهده من 101</div><div class="progress" style="margin-top:12px"><i style="width:${fullInd / 1.01}%"></i></div></div>
          <div class="card kpi"><div class="v num" data-c="${visitItems}">0</div><div class="k">بند يُشاهَد يوم الزيارة (حصص ومعاينات)</div></div>
          <div class="card kpi"><div class="v num" data-c="12">0</div><div class="k">معلمًا مستهدفًا · الصفوف 3–6 · الحصص 1–4</div></div>
          <div class="card kpi" style="grid-column:span 4;display:flex;gap:18px;align-items:center;flex-wrap:wrap"><span class="chip gold">المرحلة الابتدائية</span><span class="dim">المواد الأساسية: لغتي · الرياضيات · العلوم · اللغة الإنجليزية</span><span class="dim">· الاختبار الوطني: نافس</span><span class="dim">· معمل علوم مستقل</span></div>
        </div>
      </div>
      <div class="stds">${S.standards.map(s => `<div class="card std" data-std="${s.number}"><div class="w num">${s.weight}</div><div class="top"><span class="ord">المعيار ${s.ordinal}</span><span class="chip gold num">${s.weight} درجة</span></div><h4>${esc(s.title)}</h4>
        <div style="display:flex;align-items:center;gap:16px">${MW.ring(prog.standards[s.number], 92, 9)}<div><div class="num gold" style="font-size:22px;font-weight:800">${(s.weight * prog.standards[s.number] / 100).toFixed(1)} <small class="muted" style="font-size:13px">/ ${s.weight}</small></div><div class="muted" style="font-size:12.5px">الدرجة المحققة</div></div></div>
        <div class="foot"><span>${s.indicatorCount} مؤشرًا</span><span>تصفح ←</span></div></div>`).join('')}</div>`;
    const rings = view.querySelectorAll('.ring .val');
    rings[0].innerHTML = `<div><div class="num" style="font-size:46px">${MW.fmtPct(prog.overall)}</div><div class="muted" style="font-size:13px">من 100</div></div>`;
    S.standards.forEach((s, i) => rings[i + 1].innerHTML = `<span class="num" style="font-size:19px">${Math.round(prog.standards[s.number])}%</span>`);
    MW.animateRings(view); view.querySelectorAll('[data-c]').forEach(el => MW.countUp(el, +el.dataset.c, 1400));
    view.querySelectorAll('[data-std]').forEach(c => c.onclick = () => go('evidence', { std: c.dataset.std }));
  }

  // ─── المدرسة ───
  function school() {
    const sc = MW.cfg.school;
    view.innerHTML = `<div class="view-title"><div><div class="eyebrow">School Profile</div><h2>بطاقة المدرسة</h2></div></div>
      <div class="school-grid">
        <div class="card school-card"><div style="display:flex;gap:14px;align-items:center"><div style="background:#fff;border-radius:18px;padding:10px"><img src="${BRAND.omariah}" style="height:96px;display:block"></div>
          <div><span class="chip gold">${esc(sc.city)}</span><h3>${esc(sc.name)}</h3><div class="dim">${esc(sc.tagline)}</div></div></div>
          <p style="font-size:16.5px;line-height:2;margin-top:22px" class="dim">${esc(sc.about)}</p>
          <div class="award-strip"><img src="${BRAND.award}" alt="جائزة التعليم للتميز"><div><div style="font-family:var(--display);font-weight:800;font-size:22px;color:#0b2a5b">المدرسة الحائزة على جائزة التعليم للتميز</div><div style="color:#5b6785">اعتزاز بمسيرة تميز نُكملها اليوم مع «موهبة»</div></div></div>
        </div>
        <div class="ach">${sc.achievements.map(a => `<div class="card a"><div class="ico">${ICONS[a.icon] || '⭐'}</div><div><h4>${esc(a.title)}</h4><div class="dim">${esc(a.text)}</div></div></div>`).join('')}
          <div class="card a"><div class="ico">🎯</div><div><h4>جاهزية موثقة لمعايير الشراكة</h4><div class="dim">ملف من 101 مؤشر ضمن 8 معايير، تُعرض شواهده كاملة إلكترونيًا يوم الزيارة وفق القاعدة 11 من الدليل.</div></div></div></div>
      </div>`;
  }

  // ─── الزيارات الصفية (القاعدتان 5 و6) ───
  const GRADES = ['الثالث', 'الرابع', 'الخامس', 'السادس'];
  // الصف والشعبة يُحفظان معًا في «الفصل المختار» بصيغة: الصف / الشعبة
  const SECTIONS = [1, 2, 3], SEP = ' / ';
  const gOf = c => String(c || '').split(SEP)[0], sOf = c => String(c || '').split(SEP)[1] || '';
  const joinGS = (g, s) => g ? (s ? g + SEP + s : g) : '';
  const secLbl = c => sOf(c) ? ' · شعبة ' + sOf(c) : '';
  // أكثر من حصة للمعلم: الإسنادات تُحفظ في الحقول نفسها مفصولة بـ « ؛ » (إسناد واحد = الصيغة السابقة تمامًا)
  const MS = ' ؛ ';
  const REMOVED = 'محذوف';
  const slotsOf = t => { const c = String(t.selectedClass || '').split(MS), p = String(t.selectedPeriod || '').split(MS), v = String(t.visited || '').split(MS), n = Math.max(c.length, p.length); return Array.from({ length: n }, (_, i) => ({ c: (c[i] || '').trim(), p: (p[i] || '').trim(), v: ((v[i] || (n === 1 ? v[0] : '')) || 'لا').trim() })); };
  const packSlots = a => ({ selectedClass: a.map(x => x.c).join(MS), selectedPeriod: a.map(x => x.p).join(MS), visited: a.map(x => x.v === 'نعم' ? 'نعم' : 'لا').join(MS) });
  const flatVisits = list => list.flatMap(t => slotsOf(t).filter(x => x.c || x.p).map(x => ({ ...t, selectedClass: x.c, selectedPeriod: x.p, visited: x.v })));
  function confirmBox(title, html, okLabel, okClass) {
    return new Promise(res => {
      let ok = false;
      const m = MW.modal(title, `<div style="font-size:15px;line-height:1.9">${html}</div><div style="display:flex;gap:10px;justify-content:flex-start;margin-top:22px"><button class="${okClass || 'btn danger-solid'}" id="ok">${okLabel}</button><button class="btn" id="no">إلغاء</button></div>`, { narrow: true, onClose: () => res(ok) });
      m.el.querySelector('#ok').onclick = () => { ok = true; m.close(); };
      m.el.querySelector('#no').onclick = () => m.close();
    });
  }
  const confirmRemove = t => confirmBox('حذف معلم من الزيارات الصفية', `هل تريد حذف المعلم <b>«${esc(t.name)}»</b> (${esc(t.coreSubject || '')}) من جدول الزيارات الصفية؟<br><span class="dim" style="font-size:13px">ستُلغى حصصه المختارة، ويمكن استعادته لاحقًا من زر «استعادة المحذوفين».</span>`, 'نعم، احذف المعلم');
  function visitsView() {
    const bySubj = {}; visits.forEach(t => (bySubj[t.coreSubject] = bySubj[t.coreSubject] || []).push(t));
    view.innerHTML = `<div class="view-title"><div><div class="eyebrow">Classroom Visits</div><h2>جدول الزيارات الصفية</h2></div><span style="flex:1"></span>
        <button class="btn" id="xPdf" title="تصدير الجدول المختار PDF بالديباجة الرسمية">⬇ PDF</button><button class="btn" id="xDoc" title="تصدير الجدول المختار Word بالديباجة الرسمية">⬇ Word</button><button class="btn" id="rnd">🎲 اقتراح عينة عشوائية</button><button class="btn ghost" id="clr">مسح الاختيار</button>${removedTeachers.length ? `<button class="btn ghost admin-only" id="rst" title="إعادة المعلمين المحذوفين إلى الجدول">↺ استعادة المحذوفين (${removedTeachers.length})</button>` : ''}</div>
      <p class="dim" style="margin-top:-10px">يختار فريق التقييم المعلمين والحصص يوم الزيارة (القاعدتان 5 و6). المستهدف: <b class="gold">12 معلمًا</b> في المواد الأساسية الأربع، للصفوف <b class="gold">من الثالث إلى السادس</b>، في <b class="gold">الحصص من الأولى إلى الرابعة</b>.</p>
      <div class="subjects">${Object.keys(bySubj).map(sj => `<div class="card subject"><h4><span class="sw" style="background:${SUBJECT_COLORS[sj]}"></span>${esc(sj)} <span class="chip num">${bySubj[sj].length}</span></h4><div class="muted" style="font-size:12.5px">${esc(bySubj[sj][0].specialization)}</div>
        ${bySubj[sj].map(t => { const sl = slotsOf(t), used = sl.filter(x => x.c || x.p), done = used.length && used.every(x => x.v === 'نعم'); return `<div class="teacher ${used.length ? 'picked' : ''} ${done ? 'visited' : ''}" data-t="${t.id}"><div class="nm"><span>${esc(t.name)}</span><span style="display:inline-flex;align-items:center;gap:6px">${done ? '<span class="chip ok">تمت الزيارة</span>' : used.length ? `<span class="chip gold">مختار${used.length > 1 ? ' · ' + used.length + ' حصص' : ''}</span>` : ''}<button class="btn sm ghost admin-only" data-rmt title="حذف المعلم من جدول الزيارات">🗑</button></span></div>
          ${sl.map((x, i) => `<div class="sel" data-i="${i}"><select class="input" data-k="grade"><option value="">الصف</option>${GRADES.map(g => `<option ${gOf(x.c) === g ? 'selected' : ''}>${g}</option>`).join('')}</select>
          <select class="input" data-k="section" ${gOf(x.c) ? '' : 'disabled'}><option value="">الشعبة</option>${SECTIONS.map(n => `<option value="${n}" ${sOf(x.c) === String(n) ? 'selected' : ''}>شعبة ${n}</option>`).join('')}</select>
          <select class="input" data-k="selectedPeriod"><option value="">الحصة</option>${[1, 2, 3, 4].map(p => `<option value="${p}" ${String(x.p) === String(p) ? 'selected' : ''}>الحصة ${p}</option>`).join('')}</select>
          <button class="btn sm ${x.v === 'نعم' ? 'teal' : ''}" data-visited>${x.v === 'نعم' ? '✓' : 'زيارة'}</button>${sl.length > 1 ? '<button class="btn sm ghost" data-del title="حذف هذه الحصة">✕</button>' : ''}</div>`).join('')}
          <button class="btn sm ghost" data-add style="margin-top:6px" title="إسناد حصة أخرى لهذا المعلم">＋ حصة أخرى</button></div>`; }).join('')}</div>`).join('')}</div>
      <div class="card timetable"><div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><h3 style="margin:0;font-family:var(--display)">مصفوفة العينة المختارة</h3><span class="grid-legend">${Object.entries(SUBJECT_COLORS).map(([k, c]) => `<span><span class="dot" style="color:${c}"></span> ${k}</span>`).join('')}</span></div>
        <div class="tt"><div></div>${[1, 2, 3, 4].map(p => `<div class="h">الحصة ${p}</div>`).join('')}
        ${GRADES.map(g => `<div class="rh">الصف ${g}</div>${[1, 2, 3, 4].map(p => `<div class="cell">${flatVisits(visits).filter(t => gOf(t.selectedClass) === g && String(t.selectedPeriod) === String(p)).map(t => `<span class="tag" style="background:${SUBJECT_COLORS[t.coreSubject]}22;color:${SUBJECT_COLORS[t.coreSubject]};border:1px solid ${SUBJECT_COLORS[t.coreSubject]}55">${esc(t.name)}${secLbl(t.selectedClass)}</span>`).join('')}</div>`).join('')}`).join('')}</div></div>`;
    view.querySelectorAll('.teacher').forEach(el => {
      const id = el.dataset.t; const t = visits.find(x => x.id === id);
      const save = async sl => { const f = packSlots(sl); Object.assign(t, f); await MW.updateVisit(id, f); visitsView(); };
      el.querySelectorAll('.sel').forEach(row => {
        const i = +row.dataset.i;
        row.querySelectorAll('select').forEach(s => s.onchange = async () => {
          const sl = slotsOf(t), x = sl[i], k = s.dataset.k, v = s.value;
          if (k === 'grade') x.c = joinGS(v, v ? sOf(x.c) : ''); else if (k === 'section') x.c = joinGS(gOf(x.c), v); else x.p = v;
          await save(sl);
        });
        row.querySelector('[data-visited]').onclick = async () => { const sl = slotsOf(t); sl[i].v = sl[i].v === 'نعم' ? 'لا' : 'نعم'; await save(sl); };
        const del = row.querySelector('[data-del]'); if (del) del.onclick = async () => { const sl = slotsOf(t); sl.splice(i, 1); await save(sl); };
      });
      el.querySelector('[data-add]').onclick = async () => { const sl = slotsOf(t); sl.push({ c: '', p: '', v: 'لا' }); await save(sl); };
      el.querySelector('[data-rmt]').onclick = async () => {
        if (!(await confirmRemove(t))) return;
        const f = { status: REMOVED, selectedClass: '', selectedPeriod: '', visited: 'لا' };
        Object.assign(t, f); await MW.updateVisit(id, f);
        visits = visits.filter(x => x !== t); removedTeachers.push(t);
        MW.toast('تم حذف المعلم', t.name + ' — يمكن استعادته من زر «استعادة المحذوفين»', 'ok'); visitsView();
      };
    });
    const rst = view.querySelector('#rst');
    if (rst) rst.onclick = async () => {
      if (!(await confirmBox('استعادة المعلمين المحذوفين', `سيعود <b class="num">${removedTeachers.length}</b> معلم إلى جدول الزيارات: ${removedTeachers.map(x => '<b>' + esc(x.name) + '</b>').join('، ')}`, 'استعادة', 'btn teal'))) return;
      for (const t of removedTeachers) { t.status = 'جاهز'; await MW.updateVisit(t.id, { status: 'جاهز' }); }
      const order = S.classroomVisits.teachers.map(x => x.id);
      visits = visits.concat(removedTeachers).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); removedTeachers = [];
      MW.toast('تمت الاستعادة', 'عاد المعلمون إلى جدول الزيارات', 'ok'); visitsView();
    };
    const exp = async kind => {
      if (!VisitsExport.count(visits)) MW.toast('لم تُختر عينة بعد', 'سيُصدَّر الجدول فارغًا مع الديباجة', 'warn');
      MW.busy('جارٍ تجهيز الملف…');
      try { await VisitsExport[kind](visits); MW.toast('تم التصدير', kind === 'pdf' ? 'ملف PDF بالديباجة الرسمية' : 'ملف Word بالديباجة الرسمية', 'ok'); }
      catch (e) { MW.toast('تعذر التصدير', e.message, 'bad'); }
      finally { MW.busy(false); }
    };
    view.querySelector('#xPdf').onclick = () => exp('pdf');
    view.querySelector('#xDoc').onclick = () => exp('word');
    view.querySelector('#rnd').onclick = async () => {
      // معلم واحد من كل مادة، بصفوف وحصص لا تتعارض
      const used = new Set();
      for (const sj of Object.keys(bySubj)) {
        const pool = bySubj[sj]; const t = pool[Math.floor(Math.random() * pool.length)];
        let g, p, k = 0; do { g = GRADES[Math.floor(Math.random() * 4)]; p = 1 + Math.floor(Math.random() * 4); k++; } while (used.has(g + p) && k < 50);
        used.add(g + p); pool.forEach(x => { if (x !== t) { x.selectedClass = ''; x.selectedPeriod = ''; } });
        t.selectedClass = joinGS(g, String(SECTIONS[Math.floor(Math.random() * SECTIONS.length)])); t.selectedPeriod = String(p);
      }
      for (const t of visits) await MW.updateVisit(t.id, { selectedClass: t.selectedClass, selectedPeriod: t.selectedPeriod });
      MW.toast('اقتراح عينة: معلم من كل مادة أساسية', 'للجنة أن تعدّل الاختيار بحرية'); visitsView();
    };
    view.querySelector('#clr').onclick = async () => { for (const t of visits) { t.selectedClass = ''; t.selectedPeriod = ''; t.visited = 'لا'; await MW.updateVisit(t.id, { selectedClass: '', selectedPeriod: '', visited: 'لا' }); } visitsView(); };
  }

  // ─── عارض الشواهد الفوري ───
  function evidence(opts) {
    if (opts.std) evState.std = String(opts.std);
    view.innerHTML = `<div class="view-title"><div><div class="eyebrow">Instant Evidence Viewer</div><h2>عارض الشواهد الرقمي</h2></div><span style="flex:1"></span><button class="btn sm admin-only" id="thBtn" title="تصميم صفحات الفواصل">🎨 تصميم الفواصل</button><button class="btn sm" id="pre" title="تحميل جميع الشواهد مسبقًا على هذا الجهاز لتُفتح فورًا أثناء العرض">⚡ تجهيز العرض السريع</button><span class="chip ok num">${evs.length} شاهد معتمد</span></div>
      <div class="ev-grid">
        <div class="card ev-tree"><div class="search"><input class="input" id="evq" placeholder="بحث فوري: رقم المؤشر أو كلمة من اسمه…" value="${esc(evState.q)}">
          <div class="tabs"><span class="chip ${evState.std === 'all' ? 'on' : ''}" data-s="all">الكل</span>${S.standards.map(s => `<span class="chip ${evState.std === String(s.number) ? 'on' : ''}" data-s="${s.number}" title="${esc(s.title)}">${s.number}</span>`).join('')}</div></div>
          <div class="ev-list" id="evl"></div></div>
        <div class="card ev-view" id="evv"><div class="ev-empty"><div><div class="big">📄</div><div style="font-weight:700;font-size:17px">اختر مؤشرًا لعرض فاصله وشواهده هنا</div><div style="font-size:13px;margin-top:6px">يُعرض الملف المعتمد المختوم والموقّع داخل الصفحة مباشرة دون تنزيل</div></div></div></div>
      </div>`;
    view.querySelector('#pre').onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      await MW.prefetch(evs, (k, n) => { b.textContent = `⚡ تحميل ${k} / ${n}`; });
      b.textContent = '✓ جاهز للعرض الفوري'; MW.toast('تم تجهيز الشواهد على هذا الجهاز', 'ستُفتح فورًا حتى مع ضعف الإنترنت', 'ok');
    };
    const list = view.querySelector('#evl');
    function renderList() {
      const q = evState.q;
      const words = q ? q.split(/\s+/) : [];
      let html = '';
      S.standards.forEach(s => {
        if (evState.std !== 'all' && String(s.number) !== evState.std) return;
        let block = '';
        s.indicators.forEach(ind => {
          const all = evs.filter(e => e.indicator === ind.code).sort((a, b) => a.fileNumber - b.fileNumber);
          const indHit = !words.length || words.every(w => (ind.code + ' ' + ind.title).includes(w));
          if (words.length && !indHit) return;
          block += `<div class="ev-ind ${all.length ? '' : 'empty'} ${evState.deck && evState.deck.code === ind.code ? 'on' : ''}" data-ind="${ind.code}" title="عرض فاصل المؤشر وشواهده"><span class="c">${ind.code}</span><span class="ti">${esc(ind.title)}</span><span class="chip num ${all.length ? 'ok' : ''}" title="عدد الشواهد">${all.length}</span></div>`;
        });
        if (block) html += `<div class="ev-std ${evState.deck && evState.deck.code === 'S' + s.number ? 'on' : ''}" data-std="${s.number}" title="عرض غلاف المعيار وفهرسه"><span>المعيار ${s.ordinal} · ${esc(s.title)}</span><span class="fx">📑 الغلاف والفهرس</span></div>` + block;
      });
      list.innerHTML = html || `<div class="ev-empty" style="height:40vh"><div>${evs.length ? 'لا نتائج مطابقة للبحث' : 'لم تُعتمد شواهد بعد'}</div></div>`;
    }
    renderList();
    view.querySelector('#evq').oninput = e => { evState.q = e.target.value.trim(); renderList(); };
    view.querySelectorAll('[data-s]').forEach(c => c.onclick = () => { evState.std = c.dataset.s; view.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === c)); renderList(); });
    list.onclick = e => {
      const sh = e.target.closest('.ev-std');
      if (sh) { evState.sel = null; openDeck(null, null, S.standards.find(x => String(x.number) === sh.dataset.std)); return; }
      const hd = e.target.closest('.ev-ind');
      if (hd) { evState.sel = null; openDeck(MW.byCode[hd.dataset.ind], null); return; }
      const it = e.target.closest('.ev-item'); if (!it) return;
      const ev = evs.find(x => x.id === it.dataset.e); evState.sel = ev.id;
      openDeck(MW.byCode[ev.indicator], ev.id);
    };
    function mark() { list.querySelectorAll('.ev-item').forEach(x => x.classList.toggle('on', x.dataset.e === evState.sel)); list.querySelectorAll('.ev-ind').forEach(x => x.classList.toggle('on', !!evState.deck && x.dataset.ind === evState.deck.code)); list.querySelectorAll('.ev-std').forEach(x => x.classList.toggle('on', !!evState.deck && 'S' + x.dataset.std === evState.deck.code)); }
    view.querySelector('#thBtn').onclick = () => {
      const m = MW.modal('تصميم صفحات الفواصل', `${PDFK.themePicker('scTh')}<p class="dim" style="font-size:12.5px">يُطبَّق على فواصل المؤشرات في العرض وفي التصدير على هذا الجهاز.</p>`, { narrow: true });
      PDFK.bindThemePicker(m.el, () => { if (evState.deck) { evState.deck.divCv = null; evState.redraw && evState.redraw(); } });
    };

    // ─── عرض المؤشر: فاصل رسمي ثم صفحات الشواهد (وضع تقديمي بملء الشاشة) ───
    function openDeck(ind, evId, std) {
      if (evState.viewer) { evState.viewer.destroy(); evState.viewer = null; }
      const mine = ind ? evs.filter(e => e.indicator === ind.code).sort((a, b) => a.fileNumber - b.fileNumber) : [];
      const front = std ? PDFK.frontRows(std, evs) : null;
      const nIdx = std ? Math.max(1, Math.ceil(std.indicators.length / 34)) : 0;
      const secs = std ? [{ front: 'cover' }].concat(Array.from({ length: nIdx }, (_, k) => ({ front: 'index', k }))) : [{ div: true }].concat(mine.map(e => ({ ev: e })));
      const head = std ? { code: 'المعيار ' + std.number, title: std.title, sub: 'الغلاف وفهرس المؤشرات' } : { code: ind.code, title: ind.title, sub: ind._std.title };
      const box = view.querySelector('#evv');
      box.innerHTML = `<div class="deck" id="deck">
        <div class="ev-meta"><span class="chip teal num">${head.code}</span><h3 id="dkTitle">${esc(head.title)}</h3><span style="flex:1"></span><span class="chip" id="dkStd">${esc(head.sub)}</span><span class="chip gold hidden" id="dkBy"></span></div>
        <div class="dk-stage" id="dkStage"><div class="dk-page" id="dkPage"></div><div class="dk-scroll hidden" id="dkScroll"></div>
          <button class="dk-nav prev" id="dkPrev" title="السابق">›</button><button class="dk-nav next" id="dkNext" title="التالي">‹</button>
          <div class="ld hidden" id="dkLd"><div><div class="spinner" style="margin:0 auto 12px"></div><div class="t">جارٍ تحميل الشاهد…</div><div class="progress" style="margin-top:10px"><i style="width:0"></i></div></div></div></div>
        <div class="dk-bar"><div class="dk-dots" id="dkDots">${secs.map((x, k) => `<button data-k="${k}" title="${x.div ? 'فاصل المؤشر' : x.front ? (x.front === 'cover' ? 'غلاف المعيار' : 'فهرس المؤشرات') : 'الشاهد ' + k}">${x.div ? '◆' : x.front ? (x.front === 'cover' ? 'الغلاف' : 'الفهرس') : String(k).padStart(2, '0')}</button>`).join('')}</div>
          <span class="num muted" id="dkCnt"></span><span style="flex:1"></span>
          <button class="btn sm" id="dkAll" title="عرض كل الملفات متتابعة بالتمرير الرأسي بعجلة الماوس">📜 كل الملفات</button><button class="btn sm" id="dkZoom" title="ملاءمة العرض / الصفحة كاملة">تكبير</button><button class="btn sm primary" id="dkFs">⛶ عرض تقديمي</button></div></div>`;
      const $ = id => box.querySelector('#' + id);
      const D = { code: std ? 'S' + std.number : ind.code, k: 0, p: 1, n: {}, docs: {}, fitW: false, tok: 0 };
      evState.deck = D; mark();
      const canvasOf = async sec => {
        if (sec.div) return D.divCv || (D.divCv = await PDFK.dividerCanvas(ind, []));
        if (sec.front === 'cover') return D.cover || (D.cover = await PDFK.coverCanvas(std, front.stats));
        if (sec.front === 'index') return (D.idx || (D.idx = await PDFK.indexCanvases(std, front.rows)))[sec.k];
        return null;
      };
      async function docOf(sec, show) {
        if (D.docs[sec.ev.id]) return D.docs[sec.ev.id];
        const bytes = await MW.fileBytes(sec.ev, show ? f => { $('dkLd').querySelector('i').style.width = Math.round(f * 100) + '%'; $('dkLd').querySelector('.t').textContent = 'جارٍ تحميل الشاهد… ' + Math.round(f * 100) + '%'; } : null);
        const d = await PDFK.openDoc(bytes); D.docs[sec.ev.id] = d; D.n[sec.ev.id] = d.numPages; return d;
      }
      async function draw() {
        const my = ++D.tok; const sec = secs[D.k]; const stage = $('dkStage'), host = $('dkPage');
        box.querySelectorAll('#dkDots button').forEach(b => b.classList.toggle('on', +b.dataset.k === D.k));
        $('dkTitle').textContent = head.title;
        const by = $('dkBy'); by.classList.toggle('hidden', !(sec.ev && sec.ev.approvedBy)); if (sec.ev) by.textContent = 'اعتمده: ' + (sec.ev.approvedBy || '');
        evState.sel = sec.ev ? sec.ev.id : null; mark();
        const W = stage.clientWidth - 24, H = stage.clientHeight - 24, dpr = window.devicePixelRatio || 1;
        let cv;
        if (sec.div || sec.front) {
          const src = await canvasOf(sec); if (my !== D.tok) return;
          const sc = D.fitW ? W / src.width : Math.min(W / src.width, H / src.height);
          cv = document.createElement('canvas'); cv.width = src.width * sc * dpr; cv.height = src.height * sc * dpr; cv.style.width = src.width * sc + 'px';
          cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
          $('dkCnt').textContent = sec.front ? (sec.front === 'cover' ? 'غلاف المعيار ' + std.number : 'فهرس مؤشرات المعيار · اختر مؤشرًا من القائمة لعرضه') : 'فاصل المؤشر · ' + mine.length + ' شاهد';
        } else {
          const ld = $('dkLd'); if (!D.docs[sec.ev.id]) ld.classList.remove('hidden');
          let d; try { d = await docOf(sec, true); } catch (e) { ld.classList.add('hidden'); MW.toast('تعذر فتح الشاهد', e.message, 'bad'); return; }
          ld.classList.add('hidden'); if (my !== D.tok) return;
          D.p = Math.min(Math.max(1, D.p), d.numPages);
          const pg = await d.getPage(D.p); const v0 = pg.getViewport({ scale: 1 });
          const sc = D.fitW ? W / v0.width : Math.min(W / v0.width, H / v0.height);
          const vp = pg.getViewport({ scale: sc * dpr });
          cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; cv.style.width = vp.width / dpr + 'px';
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; if (my !== D.tok) return;
          $('dkCnt').textContent = `الشاهد ${D.k} من ${secs.length - 1} · صفحة ${D.p} من ${d.numPages}`;
          // تجهيز الشاهد التالي في الخلفية
          const nx = secs[D.k + 1]; if (nx && nx.ev && D.p >= d.numPages - 1) docOf(nx, false).catch(() => { });
        }
        host.innerHTML = ''; host.appendChild(cv); stage.classList.toggle('fitw', D.fitW); if (D.fitW) stage.scrollTop = 0;
      }
      // ─── وضع «كل الملفات»: كل الصفحات متتابعة رأسيًا بعجلة الماوس (تحميل كسول) ───
      const allSecs = std ? secs.concat(std.indicators.flatMap(i => { const m = evs.filter(e => e.indicator === i.code).sort((a, b) => a.fileNumber - b.fileNumber); return m.length ? [{ div: true, ind: i }].concat(m.map(e => ({ ev: e }))) : []; })) : secs;
      let io = null;
      function buildScroll() {
        const sc = $('dkScroll'); sc.innerHTML = ''; if (io) io.disconnect();
        const W = Math.min(980, $('dkStage').clientWidth - 48), H = W * 1.414;
        allSecs.forEach((sec, k) => {
          const n = sec.ev ? Math.max(1, +sec.ev.pages || 1) : 1;
          for (let p = 1; p <= n; p++) {
            const ph = document.createElement('div'); ph.className = 'sc-pg'; ph.style.width = W + 'px'; ph.style.minHeight = H + 'px';
            ph._sec = sec; ph._p = p; ph.dataset.k = k;
            if (p === 1 && sec.ev) ph.dataset.label = 'الشاهد ' + (sec.ev.title || '') ;
            sc.appendChild(ph);
          }
        });
        io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && !en.target._done) { en.target._done = true; paint(en.target, W); } }), { root: $('dkStage'), rootMargin: '1200px 0px' });
        sc.querySelectorAll('.sc-pg').forEach(x => io.observe(x));
      }
      async function paint(ph, W) {
        const sec = ph._sec, dpr = window.devicePixelRatio || 1; let cv;
        try {
          if (sec.ev) {
            const d = await docOf(sec, false); if (ph._p > d.numPages) { ph.remove(); return; }
            const pg = await d.getPage(ph._p); const v0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: W / v0.width * dpr });
            cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; cv.style.width = W + 'px';
            await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
            if (ph._p === 1 && d.numPages > (+sec.ev.pages || 1)) { let last = ph; while (last.nextSibling && last.nextSibling._sec === sec) last = last.nextSibling; for (let p = (+sec.ev.pages || 1) + 1; p <= d.numPages; p++) { const x = document.createElement('div'); x.className = 'sc-pg'; x.style.width = W + 'px'; x.style.minHeight = W * 1.414 + 'px'; x._sec = sec; x._p = p; x.dataset.k = ph.dataset.k; last.after(x); last = x; io.observe(x); } }
          } else {
            const src = sec.div && sec.ind ? await PDFK.dividerCanvas(sec.ind, []) : await canvasOf(sec);
            cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = W * dpr * src.height / src.width; cv.style.width = W + 'px';
            cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
          }
          ph.innerHTML = ''; ph.style.minHeight = ''; ph.appendChild(cv);
        } catch (e) { ph.textContent = 'تعذر عرض هذه الصفحة'; }
      }
      function setAll(on) {
        D.all = on; $('dkStage').classList.toggle('scroll', on); $('dkScroll').classList.toggle('hidden', !on); $('dkPage').classList.toggle('hidden', on);
        $('dkAll').classList.toggle('primary', on); $('dkAll').textContent = on ? '📄 صفحة صفحة' : '📜 كل الملفات';
        if (on) { buildScroll(); $('dkCnt').textContent = 'كل الملفات · مرّر بعجلة الماوس'; } else { if (io) io.disconnect(); $('dkScroll').innerHTML = ''; draw(); }
        localStorage.setItem('mw.scrollAll', on ? '1' : '');
      }
      $('dkAll').onclick = () => setAll(!D.all);
      async function step(dir) {
        if (D.all) { const st = $('dkStage'); st.scrollBy({ top: dir * st.clientHeight * .9, behavior: 'smooth' }); return; }
        const sec = secs[D.k];
        if (sec.ev && D.docs[sec.ev.id]) { const n = D.docs[sec.ev.id].numPages; if (dir > 0 && D.p < n) { D.p++; return draw(); } if (dir < 0 && D.p > 1) { D.p--; return draw(); } }
        const k = D.k + dir; if (k < 0 || k >= secs.length) return;
        D.k = k; D.p = 1;
        if (dir < 0 && secs[k].ev) { try { const d = await docOf(secs[k], true); D.p = d.numPages; } catch (e) { } }
        draw();
      }
      $('dkNext').onclick = () => step(1); $('dkPrev').onclick = () => step(-1);
      $('dkDots').onclick = e => { const b = e.target.closest('button'); if (!b) return; D.k = +b.dataset.k; D.p = 1; if (D.all) { const t = $('dkScroll').querySelector(`.sc-pg[data-k="${D.k}"]`); if (t) t.scrollIntoView({ behavior: 'smooth' }); return; } draw(); };
      $('dkZoom').onclick = () => { D.fitW = !D.fitW; $('dkZoom').textContent = D.fitW ? 'الصفحة كاملة' : 'تكبير'; draw(); };
      const deck = $('deck');
      $('dkFs').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else deck.requestFullscreen && deck.requestFullscreen().catch(() => { }); };
      const onKey = e => {
        if (!document.body.contains(deck)) return document.removeEventListener('keydown', onKey);
        if (D.all && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown')) return;
        if (e.target.matches('input,textarea,select')) return;
        if (e.key === 'ArrowLeft' || e.key === ' ') { e.preventDefault(); step(1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); step(-1); }
        if (e.key === 'f' || e.key === 'F' || e.key === 'ب') $('dkFs').click();
      };
      document.addEventListener('keydown', onKey);
      let rw = 0; const ro = new ResizeObserver(() => { if (D.all) { const w = $('dkStage').clientWidth; if (Math.abs(w - rw) > 40) { rw = w; buildScroll(); } return; } draw(); }); ro.observe($('dkStage'));
      deck.addEventListener('fullscreenchange', () => { $('dkFs').textContent = document.fullscreenElement ? '✕ إنهاء العرض' : '⛶ عرض تقديمي'; });
      evState.redraw = () => draw();
      evState.viewer = { destroy() { if (io) io.disconnect(); ro.disconnect(); D.tok++; document.removeEventListener('keydown', onKey); evState.deck = null; } };
      if (evId) { const k = secs.findIndex(x => x.ev && x.ev.id === evId); if (k > 0) D.k = k; }
      if (localStorage.getItem('mw.scrollAll')) { rw = $('dkStage').clientWidth; setAll(true); } else draw();
    }
  }

  // ─── وضع العرض ───
  function togglePresent(force) {
    const on = force != null ? force : !document.body.classList.contains('present');
    document.body.classList.toggle('present', on);
    document.getElementById('btnPresent').textContent = on ? 'إنهاء وضع العرض' : 'وضع العرض للجنة';
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => { });
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => { });
    localStorage.setItem('mw.present', on ? '1' : '');
  }
  document.getElementById('btnPresent').onclick = () => togglePresent();
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'ح') togglePresent();
    const order = ['welcome', 'cockpit', 'school', 'visits', 'evidence'];
    const i = order.indexOf(current);
    if (e.key === 'PageDown') go(order[Math.min(order.length - 1, i + 1)]);
    if (e.key === 'PageUp') go(order[Math.max(0, i - 1)]);
  });
  document.getElementById('nav').onclick = e => { const a = e.target.closest('[data-v]'); if (a) go(a.dataset.v); };
  view.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  document.getElementById('btnSettings').onclick = () => Settings.open();
  if (localStorage.getItem('mw.present')) document.body.classList.add('present'), document.getElementById('btnPresent').textContent = 'إنهاء وضع العرض';

  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== current && ['welcome', 'cockpit', 'school', 'visits', 'evidence'].includes(h)) go(h); });
  // الزائر (بلا رمز إدارة) لا يرى أدوات الإدارة
  document.body.classList.toggle('viewer', MW.mode() === 'cloud' && !MW.cfg.adminToken);

  // تحديث حيّ: كل دقيقة تُجلب الشواهد، وإن تغيّرت تُحدَّث الشاشة الحالية
  const sig = list => list.map(e => e.id).sort().join('|');
  setInterval(async () => {
    if (document.hidden || MW.mode() !== 'cloud') return;
    try {
      const fresh = await MW.listEvidence(true);
      if (sig(fresh) === sig(evs)) return;
      const added = fresh.length - evs.length;
      evs = fresh; prog = MW.computeProgress(evs);
      if (!(current === 'evidence' && evState.viewer)) go(current);
      MW.toast('تم تحديث البيانات', added > 0 ? `أُضيف ${added} شاهد جديد · الجاهزية ${prog.overall} من 100` : `الجاهزية ${prog.overall} من 100`, 'ok');
    } catch (e) { /* يُعاد المحاولة في الدورة التالية */ }
  }, 60000);

  (async () => { await load(); go(['welcome', 'cockpit', 'school', 'visits', 'evidence'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'welcome'); })();
})();
