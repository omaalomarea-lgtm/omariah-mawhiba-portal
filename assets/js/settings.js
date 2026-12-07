/* الإعدادات والربط السحابي وأدوات المحاكاة — مشتركة بين الواجهتين */
(function () {
  'use strict';
  const esc = MW.esc;
  function open() {
    const c = MW.cfg;
    const ach = c.school.achievements.map(a => a.title + ' | ' + a.text).join('\n');
    const m = MW.modal('الإعدادات والربط السحابي', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:26px">
        <div>
          <div class="sec" style="margin-top:0"><h3>الربط بمحرك Google Apps Script</h3><span class="line"></span></div>
          <p class="muted" style="margin:0 0 6px;font-size:13px">اتركها فارغة للعمل في <b>وضع المحاكاة المحلية</b> (يُحفظ كل شيء في هذا المتصفح). بعد النشر الصق رابط <span class="kbd">/exec</span> والرمزين من سجل تنفيذ الدالة <span class="kbd">setup</span>.</p>
          <label class="f">رابط المحرك (Web App URL)</label><input class="input" id="sEndpoint" dir="ltr" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c.endpoint)}">
          <label class="f">رمز الإدارة — لجهاز فريق الجودة فقط</label><input class="input" id="sAdmin" dir="ltr" type="password" value="${esc(c.adminToken)}">
          <label class="f">رمز العرض — لجهاز العرض أمام اللجنة</label><input class="input" id="sView" dir="ltr" type="password" value="${esc(c.viewToken)}">
          <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="btn teal" id="sTest">اختبار الاتصال</button><span id="sRes" class="muted" style="align-self:center;font-size:13px"></span></div>
          <div class="sec"><h3>الاعتماد</h3><span class="line"></span></div>
          <label class="f">اسم/صفة المعتمِد (يظهر في تذييل الشواهد)</label><input class="input" id="sApprover" value="${esc(c.approver)}">
          <div class="sec"><h3>وضع المحاكاة المحلية</h3><span class="line"></span></div>
          <p class="muted" style="font-size:13px;margin:0 0 10px">لتجربة النظام فورًا: يولّد شواهد <b>تجريبية</b> موسومة بوضوح أنها ليست حقيقية، مختومة وموقّعة، في نسبة من المواضع.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap"><select class="input" id="sPct" style="width:auto"><option value="25">25%</option><option value="50" selected>50%</option><option value="80">80%</option></select><button class="btn" id="sDemo">توليد شواهد تجريبية</button><button class="btn ghost" id="sClear">مسح البيانات المحلية</button></div>
        </div>
        <div>
          <div class="sec" style="margin-top:0"><h3>بطاقة المدرسة (بوابة العرض)</h3><span class="line"></span></div>
          <label class="f">اسم المدرسة</label><input class="input" id="sName" value="${esc(c.school.name)}">
          <label class="f">المدينة</label><input class="input" id="sCity" value="${esc(c.school.city)}">
          <label class="f">العبارة التعريفية</label><input class="input" id="sTag" value="${esc(c.school.tagline)}">
          <label class="f">نبذة</label><textarea class="input" id="sAbout" rows="4">${esc(c.school.about)}</textarea>
          <label class="f">الإنجازات — سطر لكل إنجاز بصيغة: العنوان | الوصف</label><textarea class="input" id="sAch" rows="6">${esc(ach)}</textarea>
          <p class="muted" style="font-size:12px">اكتب الإنجازات بأرقامها الفعلية (المراكز، السنوات، أسماء المسابقات) لتظهر للجنة كما هي.</p>
        </div>
      </div>
      <hr class="sep"><div style="display:flex;gap:10px;justify-content:flex-start"><button class="btn primary" id="sSave">حفظ الإعدادات</button></div>`);
    const $ = id => m.body.querySelector('#' + id);
    const collect = () => ({
      endpoint: $('sEndpoint').value.trim(), adminToken: $('sAdmin').value.trim(), viewToken: $('sView').value.trim(), approver: $('sApprover').value.trim(),
      school: { name: $('sName').value.trim(), city: $('sCity').value.trim(), tagline: $('sTag').value.trim(), about: $('sAbout').value.trim(),
        achievements: $('sAch').value.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => { const [t, ...r] = l.split('|'); return { icon: ['award', 'robot', 'star', 'medal'][i % 4], title: t.trim(), text: r.join('|').trim() }; }) }
    });
    $('sSave').onclick = () => { MW.saveCfg(collect()); MW.toast('تم حفظ الإعدادات', MW.mode() === 'cloud' ? 'الوضع: متصل بالسحابة' : 'الوضع: المحاكاة المحلية'); m.close(); setTimeout(() => location.reload(), 300); };
    $('sTest').onclick = async () => {
      MW.saveCfg(collect()); $('sRes').textContent = 'جارٍ الاختبار…';
      try { const j = await MW.ping(); $('sRes').innerHTML = '<span style="color:var(--ok)">✓ متصل — ' + esc(j.school || '') + '</span>'; }
      catch (e) { $('sRes').innerHTML = '<span style="color:var(--bad)">✕ ' + esc(e.message) + '</span>'; }
    };
    $('sClear').onclick = async () => { if (MW.mode() === 'cloud') return MW.toast('غير متاح في الوضع السحابي', '', 'warn'); await MW.clearLocal(); MW.toast('تم مسح البيانات المحلية'); };
    $('sDemo').onclick = async () => {
      if (MW.mode() === 'cloud') return MW.toast('توليد البيانات التجريبية متاح في وضع المحاكاة فقط', 'لا تُرفع شواهد تجريبية إلى السحابة', 'warn');
      const pct = +$('sPct').value / 100; m.close(); await seedDemo(pct);
    };
  }

  async function seedDemo(pct) {
    await MW.fontsReady();
    const a = MW.getAssets(); const ev = await MW.listEvidence(true);
    const prog = MW.computeProgress(ev);
    const todo = [];
    MW.indicators.forEach(ind => MW.slotsOf(ind).forEach(sl => { if (!prog.isDone(ind.code, sl.kind, sl.number) && Math.random() < pct) todo.push([ind, sl]); }));
    let k = 0;
    for (const [ind, sl] of todo) {
      MW.busy('توليد شواهد تجريبية… ' + (++k) + ' / ' + todo.length, 100 * k / todo.length);
      const r = await PDFK.demoEvidence(ind, sl, { school: MW.cfg.school.name, header: true, footer: true, pageNumbers: true, fit: true, applyTo: 'last', approvedBy: MW.cfg.approver,
        stamp: { enabled: true, src: a.stamp, x: .1, y: .78, w: .22, opacity: .9 }, sign: { enabled: true, src: a.signature, x: .36, y: .82, w: .15, opacity: 1 } });
      await MW.upload({ indicator: ind.code, fileNumber: sl.number, kind: sl.kind, title: sl.kind === 'referral' ? 'بطاقة إحالة - ' + sl.referral.label : sl.label, bytes: r.bytes, pages: r.pages, approvedBy: MW.cfg.approver, academicYear: 'current', notes: 'شاهد تجريبي (وضع المحاكاة)' });
    }
    MW.busy(false); MW.toast('تم توليد ' + todo.length + ' شاهدًا تجريبيًا', 'جميعها موسومة «نسخة تجريبية»'); setTimeout(() => location.reload(), 900);
  }

  window.Settings = { open, seedDemo };
})();
