/* ══════════════════════════════════════════════════════════════════
   محرك الختم والتوقيع الجماعي (ورقة ورقة) — لوحة تفاعلية بمعاينة حية
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const esc = MW.esc;
  const POS_KEY = 'mw.portal.stampPos.v1';

  function open(ind, slot, onDone) {
    const assets = MW.getAssets();
    const savedPos = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    const st = {
      files: [], merged: null, pages: 0, page: 1, result: null,
      stamp: Object.assign({ enabled: true, src: assets.stamp, x: .08, y: .76, w: .22, opacity: .92 }, savedPos.stamp || {}, { src: assets.stamp }),
      sign: Object.assign({ enabled: true, src: assets.signature, x: .34, y: .8, w: .16, opacity: 1 }, savedPos.sign || {}, { src: assets.signature }),
      header: true, footer: true, pageNumbers: true, fit: true, previousYear: false, applyTo: 'all', dateMode: 'today', customDate: localStorage.getItem('mw.customDate') || '', dateUnderStamp: localStorage.getItem('mw.dateUnder') === '1'
    };
    if (!st.stamp.src) st.stamp.enabled = false;
    if (!st.sign.src) st.sign.enabled = false;
    if (!assets.stamp || !assets.signature) MW.toast('الختم أو التوقيع غير متاح على هذا الجهاز', 'تأكد من إدخال رمز الإدارة، أو ارفع الصورتين من خانة الختم والتوقيع', 'warn');
    const title = slot.kind === 'referral' ? 'بطاقة إحالة - ' + slot.referral.label : slot.label;
    const m = MW.modal(`تجهيز واعتماد · المؤشر <span class="gold num">${ind.code}</span> · الملف <span class="gold num">${slot.number}</span> — ${esc(slot.label)}`, `
      <div class="st-grid">
        <div class="st-panel">
          <div class="st-box"><h4><span class="n">1</span>ملف الشاهد</h4>
            <div class="drop" id="drop"><b>اسحب ملفات PDF أو صورًا هنا</b><div class="muted" style="font-size:13px">أو اضغط للاختيار · تُدمج عدة ملفات/صور في PDF واحد بالترتيب</div></div>
            <input type="file" id="fileIn" multiple accept="application/pdf,image/*,.jfif" class="hidden">
            <div class="flist" id="flist"></div>
            ${slot.file ? `<p class="muted" style="font-size:12.5px;margin:10px 0 0"><b class="gold">شرط القبول:</b> ${esc(slot.file.acceptanceCondition)} <br><b class="gold">العدد الأدنى:</b> ${esc(slot.file.minimumCount || '')}</p>` : ''}
          </div>
          <div class="st-box"><h4><span class="n">2</span>الختم والتوقيع</h4>
            ${assetRow('stamp', 'الختم الرسمي')}${assetRow('sign', 'التوقيع')}
            <p class="muted" style="font-size:12px;margin:0">اسحب الختم والتوقيع على المعاينة، وغيّر الحجم من المقبض الدائري. يُحفظ الموضع للمرات القادمة.</p>
          </div>
          <div class="st-box"><h4><span class="n">3</span>الترويسة والتذييل (القاعدة 8)</h4>
            <label class="f" style="margin-top:0">عنوان الشاهد</label><input class="input" id="title" value="${esc(title)}">
            <label class="chk"><input type="checkbox" id="oHeader" checked>ترويسة: اسم المدرسة · رقم المؤشر والملف</label>
            <label class="chk"><input type="checkbox" id="oFooter" checked>تذييل: تاريخ الاعتماد (هجري/ميلادي) واسم المعتمِد</label>
            <label class="chk"><input type="checkbox" id="oNums" checked>ترقيم الصفحات «صفحة س من ن»</label>
            <label class="chk"><input type="checkbox" id="oFit" checked>تصغير المحتوى قليلًا كي لا تغطي الترويسة أي نص</label>
            ${dateControls('o')}
            <label class="f">تطبيق الختم والتوقيع على</label>
            <select class="input" id="oApply"><option value="all">جميع الصفحات (ورقة ورقة)</option><option value="last">الصفحة الأخيرة فقط</option><option value="first">الصفحة الأولى فقط</option></select>
            <label class="f">المعتمِد</label><input class="input" id="approver" value="${esc(MW.cfg.approver)}">
            <label class="f">كلمات مفتاحية للبحث (اختياري)</label><input class="input" id="kw" placeholder="مثال: لغتي، الصف الخامس">
          </div>
        </div>
        <div class="st-preview">
          <div class="bar"><b>المعاينة الحية</b><span class="muted" id="pgInfo" style="font-size:13px"></span><span style="flex:1"></span>
            <button class="btn sm" id="pPrev">السابقة</button><button class="btn sm" id="pNext">التالية</button></div>
          <div class="st-canvas-wrap" id="wrap"><div class="empty" style="height:50vh">ارفع ملف الشاهد لبدء المعاينة</div></div>
          <div class="bar" style="border-top:1px solid var(--line);border-bottom:0">
            <button class="btn primary" id="apply" disabled>تطبيق الختم والتوقيع على جميع الصفحات</button>
            <button class="btn" id="dl" disabled>تنزيل النسخة المعتمدة</button>
            <span style="flex:1"></span>
            <button class="btn teal" id="up" disabled>اعتماد ورفع ${MW.mode() === 'cloud' ? 'للسحابة' : '(محليًا)'}</button>
          </div>
        </div>
      </div>`, { sticky: true });
    const $ = id => m.body.querySelector('#' + id);

    function assetRow(k, label) {
      const a = k === 'stamp' ? st.stamp : st.sign;
      return `<div class="asset"><div class="thumb"><img id="${k}Img" src="${a.src || ''}"></div><div>
        <label class="chk" style="margin-top:0"><input type="checkbox" id="${k}On" ${a.enabled ? 'checked' : ''}><b>${label}</b></label>
        <div class="rowc"><span>الحجم</span><input type="range" id="${k}W" min="5" max="60" value="${Math.round(a.w * 100)}"></div>
        <div class="rowc"><span>الشفافية</span><input type="range" id="${k}O" min="20" max="100" value="${Math.round(a.opacity * 100)}"></div>
        <div style="display:flex;gap:6px;margin-top:6px"><button class="btn sm" data-up="${k}">رفع صورة</button><button class="btn sm ghost" data-reset="${k}">الافتراضي</button></div>
        <input type="file" accept="image/*,.jfif" class="hidden" id="${k}File"></div></div>`;
    }

    // ─── الملفات ───
    const drop = $('drop'), fin = $('fileIn');
    drop.onclick = () => fin.click();
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };
    fin.onchange = () => { addFiles(fin.files); fin.value = ''; };
    function addFiles(list) { st.files.push(...Array.from(list)); renderList(); remerge(); }
    function renderList() {
      $('flist').innerHTML = st.files.map((f, i) => `<div class="fi"><b class="num">${i + 1}</b><span title="${esc(f.name)}">${esc(f.name)}</span>
        <button class="btn sm icon ghost" data-mv="${i}:-1" title="أعلى">▲</button><button class="btn sm icon ghost" data-mv="${i}:1" title="أسفل">▼</button><button class="btn sm icon ghost" data-rm="${i}" title="حذف">✕</button></div>`).join('');
    }
    $('flist').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rm != null) st.files.splice(+b.dataset.rm, 1);
      if (b.dataset.mv) { const [i, d] = b.dataset.mv.split(':').map(Number); const j = i + d; if (j >= 0 && j < st.files.length) [st.files[i], st.files[j]] = [st.files[j], st.files[i]]; }
      renderList(); remerge();
    };
    async function remerge() {
      st.result = null; $('dl').disabled = $('up').disabled = true;
      if (!st.files.length) { st.merged = null; $('apply').disabled = true; $('wrap').innerHTML = '<div class="empty" style="height:50vh">ارفع ملف الشاهد لبدء المعاينة</div>'; return; }
      try {
        MW.busy('دمج الملفات وتجهيزها…');
        const r = await PDFK.mergeFiles(st.files, (i, n, name) => MW.busy('دمج: ' + name, 100 * i / n));
        st.merged = r.bytes; st.pages = r.pages; st.page = Math.min(st.page, r.pages) || 1;
        $('apply').disabled = false; await preview();
      } catch (e) { MW.toast('تعذر قراءة الملف', e.message, 'bad'); } finally { MW.busy(false); }
    }

    // ─── المعاينة والسحب ───
    let stageEl;
    async function preview() {
      if (!st.merged) return;
      const wrap = $('wrap');
      const probe = await PDFK.renderPage(st.merged, st.page, 100);
      const width = Math.max(320, Math.min(760, wrap.clientWidth - 48, (wrap.clientHeight - 48) / probe.ratio));
      const { canvas } = await PDFK.renderPage(st.merged, st.page, width);
      wrap.innerHTML = ''; stageEl = document.createElement('div'); stageEl.className = 'st-stage'; stageEl.style.width = width + 'px';
      canvas.style.width = '100%'; stageEl.appendChild(canvas);
      if (st.header) stageEl.insertAdjacentHTML('beforeend', `<div class="hb" style="top:0"><span>${esc(MW.cfg.school.name)}</span>${st.dateMode === 'previous' ? '<span style="color:#9b1c1c">من العام الدراسي السابق</span>' : ''}<span>المؤشر ${ind.code} · الملف ${slot.number}</span></div>`);
      if (st.footer || st.pageNumbers) stageEl.insertAdjacentHTML('beforeend', `<div class="hb f"><span>${st.footer ? previewDate(st) : ''}</span><span>${st.pageNumbers ? 'صفحة ' + st.page + ' من ' + st.pages : ''}</span></div>`);
      wrap.appendChild(stageEl);
      const applies = st.applyTo === 'all' || (st.applyTo === 'first' && st.page === 1) || (st.applyTo === 'last' && st.page === st.pages);
      if (applies) { overlay('stamp', 'الختم'); overlay('sign', 'التوقيع'); }
      $('pgInfo').textContent = `صفحة ${st.page} من ${st.pages}` + (applies ? '' : ' · لا يُطبَّق الختم على هذه الصفحة');
    }
    function overlay(k, tag) {
      const a = st[k]; if (!a.enabled || !a.src) return;
      const el = document.createElement('div'); el.className = 'ov';
      el.innerHTML = `<img src="${a.src}"><span class="tag">${tag}</span><span class="h"></span>`;
      const place = () => { el.style.left = (a.x * 100) + '%'; el.style.top = (a.y * 100) + '%'; el.style.width = (a.w * 100) + '%'; el.style.opacity = a.opacity; };
      place(); stageEl.appendChild(el);
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId);
        const R = stageEl.getBoundingClientRect(); const resize = e.target.classList.contains('h');
        const sx = e.clientX, sy = e.clientY, ox = a.x, oy = a.y, ow = a.w;
        const mv = ev => {
          const dx = (ev.clientX - sx) / R.width, dy = (ev.clientY - sy) / R.height;
          if (resize) { const nw = Math.max(.04, Math.min(.7, ow - dx)); a.x = ox + (ow - nw); a.w = nw; $(k + 'W').value = Math.round(nw * 100); }
          else { a.x = Math.max(-.05, Math.min(1 - a.w * .3, ox + dx)); a.y = Math.max(0, Math.min(.98, oy + dy)); }
          place();
        };
        const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); savePos(); invalidate(); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
      });
    }
    function savePos() { const p = k => ({ x: st[k].x, y: st[k].y, w: st[k].w, opacity: st[k].opacity, enabled: st[k].enabled }); localStorage.setItem(POS_KEY, JSON.stringify({ stamp: p('stamp'), sign: p('sign') })); }
    function invalidate() { st.result = null; $('dl').disabled = $('up').disabled = true; $('apply').textContent = 'تطبيق الختم والتوقيع على جميع الصفحات'; }
    $('pPrev').onclick = () => { if (st.page > 1) { st.page--; preview(); } };
    $('pNext').onclick = () => { if (st.page < st.pages) { st.page++; preview(); } };

    // ─── أدوات الختم ───
    ['stamp', 'sign'].forEach(k => {
      $(k + 'On').onchange = e => { st[k].enabled = e.target.checked; savePos(); invalidate(); preview(); };
      $(k + 'W').oninput = e => { st[k].w = e.target.value / 100; invalidate(); preview(); };
      $(k + 'O').oninput = e => { st[k].opacity = e.target.value / 100; invalidate(); preview(); };
      $(k + 'File').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        MW.busy('تنظيف الخلفية…'); try {
          const clean = await PDFK.cleanInk(await PDFK.fileToDataUrl(f));
          st[k].src = clean; $(k + 'Img').src = clean; MW.saveAssets(k === 'stamp' ? { stamp: clean } : { signature: clean });
          MW.toast('تم حفظ ' + (k === 'stamp' ? 'الختم' : 'التوقيع') + ' محليًا', 'لن تحتاج لرفعه مرة أخرى'); invalidate(); preview();
        } finally { MW.busy(false); }
      };
    });
    m.body.querySelectorAll('[data-up]').forEach(b => b.onclick = () => $(b.dataset.up + 'File').click());
    m.body.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => {
      const k = b.dataset.reset; MW.saveAssets(k === 'stamp' ? { stamp: null } : { signature: null });
      st[k].src = k === 'stamp' ? BRAND.stamp : BRAND.signature; $(k + 'Img').src = st[k].src; invalidate(); preview();
    });
    const bind = (id, key) => $(id).onchange = e => { st[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; invalidate(); preview(); };
    bind('oHeader', 'header'); bind('oFooter', 'footer'); bind('oNums', 'pageNumbers'); bind('oFit', 'fit'); bind('oApply', 'applyTo');
    wireDate(m.body, 'o', st, () => { invalidate(); preview(); });

    // ─── التطبيق والاعتماد ───
    $('apply').onclick = async () => {
      try {
        await MW.fontsReady();
        MW.busy('ختم وتوقيع الصفحات…', 0);
        st.result = await PDFK.stampAll(st.merged, {
          school: MW.cfg.school.name, indicator: ind.code, fileNumber: slot.number, title: $('title').value.trim(), approvedBy: $('approver').value.trim(),
          stamp: st.stamp, sign: st.sign, header: st.header, footer: st.footer, pageNumbers: st.pageNumbers, fit: st.fit, applyTo: st.applyTo,
          dateMode: st.dateMode, customDate: st.customDate, dateUnderStamp: st.dateUnderStamp
        }, (i, n) => MW.busy(`ختم وتوقيع الصفحة ${i + 1} من ${n}…`, 100 * (i + 1) / n));
        MW.busy(false);
        $('dl').disabled = $('up').disabled = false; $('apply').textContent = '✓ تم التطبيق على ' + st.result.pages + ' صفحة — إعادة التطبيق';
        // عرض النتيجة
        const v = MW.modal('النسخة المعتمدة — معاينة النتيجة', '<div style="height:75vh" id="rv"></div>');
        const viewer = PDFK.Viewer(v.body.querySelector('#rv')); await viewer.open(st.result.bytes);
      } catch (e) { MW.busy(false); MW.toast('تعذر تطبيق الختم', e.message, 'bad'); console.error(e); }
    };
    const fname = () => `${ind.code} - ${String(slot.number).padStart(2, '0')} - ${$('title').value.trim()}.pdf`;
    $('dl').onclick = () => st.result && MW.download(st.result.bytes, fname());
    $('up').onclick = async () => {
      if (!st.result) return;
      try {
        MW.busy(MW.mode() === 'cloud' ? 'رفع الشاهد إلى مجلد المؤشر في Google Drive…' : 'حفظ الشاهد محليًا…');
        const rec = await MW.upload({ indicator: ind.code, fileNumber: slot.number, kind: slot.kind, title: $('title').value.trim(), bytes: st.result.bytes, pages: st.result.pages, approvedBy: $('approver').value.trim(), academicYear: st.dateMode === 'previous' ? 'previous' : 'current', keywords: $('kw').value.trim() });
        MW.busy(false); MW.toast('تم الاعتماد والرفع', rec.fileName || ''); m.close(); onDone && onDone(rec);
      } catch (e) { MW.busy(false); MW.toast('تعذر الرفع', e.message, 'bad'); }
    };
  }

  // ─── خيار التاريخ المرن (مشترك بين الختم والاستيراد وتحرير الصفحات) ───
  function dateControls(p) {
    return `<label class="f">التاريخ على الورقة</label>
      <select class="input" id="${p}DateMode"><option value="today">تاريخ اليوم تلقائيًا (هجري وميلادي)</option><option value="none">بدون تاريخ</option><option value="custom">تاريخ مخصص…</option><option value="previous">وسم «من العام الدراسي السابق» (القاعدة 7)</option></select>
      <input class="input hidden" id="${p}CustomDate" placeholder="اكتب التاريخ كما تريد ظهوره، مثل: 15/03/1447هـ" style="margin-top:8px">
      <label class="chk"><input type="checkbox" id="${p}DateUnder">طباعة التاريخ أو الوسم تحت الختم أيضًا</label>`;
  }
  function wireDate(root, p, st, onChange) {
    const q = id => root.querySelector('#' + p + id);
    const sel = q('DateMode'), cus = q('CustomDate'), und = q('DateUnder');
    sel.value = st.dateMode; cus.value = st.customDate; und.checked = st.dateUnderStamp; cus.classList.toggle('hidden', st.dateMode !== 'custom');
    sel.onchange = () => { st.dateMode = sel.value; cus.classList.toggle('hidden', sel.value !== 'custom'); if (sel.value === 'custom') cus.focus(); onChange && onChange(); };
    cus.oninput = () => { st.customDate = cus.value.trim(); localStorage.setItem('mw.customDate', st.customDate); onChange && onChange(); };
    und.onchange = () => { st.dateUnderStamp = und.checked; localStorage.setItem('mw.dateUnder', und.checked ? '1' : ''); onChange && onChange(); };
  }
  function previewDate(st) {
    return st.dateMode === 'none' ? '' : st.dateMode === 'custom' ? (st.customDate ? 'التاريخ: ' + MW.esc(st.customDate) : '') : st.dateMode === 'previous' ? '' : 'تاريخ الاعتماد: ' + MW.hijri(new Date());
  }

  /** إعدادات الختم الافتراضية (الموضع المحفوظ + الختم والتوقيع) للاستيراد وتحرير الصفحات */
  function defaults() {
    const a = MW.getAssets(); const sp = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    const stamp = Object.assign({ enabled: true, x: .08, y: .76, w: .22, opacity: .92 }, sp.stamp || {}, { src: a.stamp });
    const sign = Object.assign({ enabled: true, x: .34, y: .8, w: .16, opacity: 1 }, sp.sign || {}, { src: a.signature });
    if (!stamp.src) stamp.enabled = false; if (!sign.src) sign.enabled = false;
    return { stamp, sign, header: true, footer: true, pageNumbers: true, fit: true, applyTo: 'all', school: MW.cfg.school.name, approvedBy: MW.cfg.approver };
  }

  /** توليد بطاقة الإحالة ورفعها */
  async function referral(ind, ref, onDone) {
    const a = MW.getAssets();
    MW.busy('إنشاء بطاقة الإحالة…');
    let card;
    try { card = await PDFK.referralCard(ind, ref, { school: MW.cfg.school.name, approvedBy: MW.cfg.approver, stamp: a.stamp, signature: a.signature }); }
    catch (e) { MW.busy(false); return MW.toast('تعذر إنشاء البطاقة', e.message, 'bad'); }
    MW.busy(false);
    const m = MW.modal(`بطاقة إحالة · المؤشر <span class="gold num">${ind.code}</span> · الموضع <span class="gold num">${ref.fileSlot}</span>`, `
      <div style="display:grid;grid-template-columns:1fr 360px;gap:24px;align-items:start">
        <div class="ref-preview"><img src="${card.preview}" alt="معاينة بطاقة الإحالة"></div>
        <div class="st-box"><h4>${esc(ref.label || 'إحالة')}</h4><p class="dim" style="font-size:14px">${esc(ref.text)}</p>
          ${ref.optional ? '<p class="chip warn">إحالة اختيارية (يجوز)</p>' : '<p class="chip teal">إحالة إلزامية</p>'}
          <hr class="sep"><div style="display:flex;flex-direction:column;gap:10px">
          <button class="btn" id="rDl">تنزيل PDF</button><button class="btn teal" id="rUp">اعتماد وحفظ في مجلد ${ind.code}</button></div></div></div>`);
    m.body.querySelector('#rDl').onclick = () => MW.download(card.bytes, `${ind.code} - ${String(ref.fileSlot).padStart(2, '0')} - بطاقة إحالة.pdf`);
    m.body.querySelector('#rUp').onclick = async () => {
      try {
        MW.busy('حفظ بطاقة الإحالة…');
        const rec = await MW.upload({ indicator: ind.code, fileNumber: ref.fileSlot, kind: 'referral', title: 'بطاقة إحالة - ' + (ref.label || ''), bytes: card.bytes, pages: 1, approvedBy: MW.cfg.approver, academicYear: 'current', keywords: 'إحالة ' + ((ref.source || {}).indicator || '') });
        MW.busy(false); MW.toast('تم حفظ بطاقة الإحالة', rec.fileName || ''); m.close(); onDone && onDone(rec);
      } catch (e) { MW.busy(false); MW.toast('تعذر الحفظ', e.message, 'bad'); }
    };
  }

  window.Stamper = { open, referral, dateControls, wireDate, defaults, previewDate };
})();
