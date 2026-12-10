/* استيراد ملفات وُضعت يدويًا في مجلدات Drive الخاصة بالمؤشرات.
   الفحص والتنزيل للقراءة فقط؛ التسجيل يمر عبر نافذة «إضافة شاهد» المعتادة بعد مراجعتك واعتمادك. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const day = s => { try { return new Date(s).toLocaleDateString('ar-SA-u-ca-gregory', { year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { return ''; } };

  async function post(body) {
    const r = await fetch(MW.cfg.endpoint, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token: MW.cfg.adminToken }, body)) });
    const j = await r.json();
    if (!j.ok) throw new Error(/إجراء غير معروف/.test(j.error || '') ? 'المحرك السحابي لم يُحدَّث بعد لدعم هذه الميزة' : (j.error || 'خطأ من الخادم'));
    return j.data;
  }
  async function fileOf(f, onProgress) {
    const parts = Math.max(1, Math.min(8, Math.ceil((f.size || 0) / (600 * 1024))));
    let done = 0;
    const chunks = await Promise.all(Array.from({ length: parts }, (_, i) => post({ action: 'driveFile', id: f.id, part: i, parts }).then(d => { done++; onProgress && onProgress(done / parts); return d; })));
    const arrs = chunks.map(c => MW.b64ToBytes(c.base64)), out = new Uint8Array(arrs.reduce((a, b) => a + b.length, 0));
    let p = 0; arrs.forEach(a => { out.set(a, p); p += a.length; });
    if (chunks[0].size && out.length !== chunks[0].size) throw new Error('اكتمل التنزيل بحجم غير متوقع: ' + f.name);
    return new File([out], f.name, { type: f.mimeType });
  }

  async function open(std, evs, onDone) {
    if (MW.mode() !== 'cloud' || !MW.cfg.adminToken) return MW.toast('هذه الميزة تعمل مع السحابة فقط', 'تحتاج الربط ورمز الإدارة من «الإعدادات والربط»', 'warn');
    MW.busy('فحص مجلدات المعيار ' + std.ordinal + ' في Drive…');
    let res;
    try { res = await post({ action: 'driveScan', standard: std.number }); }
    catch (e) { MW.toast('تعذر فحص Drive', e.message, 'bad'); return; }
    finally { MW.busy(false); }
    const files = res.files || [], groups = {};
    files.forEach(f => (groups[f.indicator || ''] = groups[f.indicator || ''] || []).push(f));
    const codes = std.indicators.map(i => i.code).filter(c => groups[c]);
    const opts = std.indicators.map(i => `<option value="${i.code}">${i.code} — ${esc(i.title.slice(0, 70))}</option>`).join('');
    const row = f => `<label class="di-row ${f.supported ? '' : 'off'}"><input type="checkbox" data-id="${esc(f.id)}" ${f.supported ? '' : 'disabled'}>
        <span class="di-n">${esc(f.name)}<small class="muted">${esc(f.path)}</small></span>
        <span class="muted num" style="white-space:nowrap">${kb(f.size)} · ${day(f.modified)}</span>
        ${f.supported ? '' : '<span class="di-bad">صيغة غير مدعومة: حوّله إلى PDF</span>'}
        <a href="${esc(f.url)}" target="_blank" rel="noopener" class="btn sm ghost" title="فتحه في Drive">↗</a></label>`;
    const group = (code, list) => {
      const ind = code && MW.byCode[code];
      return `<div class="di-grp" data-code="${code}"><div class="di-h">${ind ? `<b class="num">${code}</b> <span>${esc(ind.title)}</span>` : '<b>ملفات في مجلد المعيار مباشرة</b> <span class="muted">(خارج مجلدات المؤشرات)</span>'}</div>
        ${list.map(row).join('')}
        <div class="di-act">${ind ? '' : `<select class="input di-to" style="max-width:420px"><option value="">اختر المؤشر…</option>${opts}</select>`}
        <button class="btn sm teal di-go">➕ إضافة المحدد كشاهد ${ind ? 'للمؤشر ' + code : ''}</button></div></div>`;
    };
    const body = files.length ? `
      <p class="dim" style="margin-top:0">هذه ملفات موجودة في مجلدات Drive الخاصة بالمعيار ${std.ordinal} ولم تُسجَّل في البوابة بعد، لذلك لا تظهر للجنة ولا تُحسب في الجاهزية.
      حدّد ملفًا أو أكثر من المؤشر نفسه ثم «إضافة المحدد كشاهد»، فتُفتح نافذة «إضافة شاهد» المعتادة لتختار الموضع والختم وتراجع قبل «اعتماد ورفع». <b>لا يُسجَّل أي شيء قبل ضغطك «اعتماد ورفع».</b></p>
      <div class="muted num" style="font-size:12.5px;margin-bottom:8px">${files.length} ملف · فُحص ${res.folders} مجلد${res.partial ? ' · <b style="color:var(--warn,#b45309)">الفحص جزئي لكثرة الملفات، أعد الفحص بعد التسجيل</b>' : ''}</div>
      ${codes.map(c => group(c, groups[c])).join('')}${groups[''] ? group('', groups['']) : ''}`
      : `<div class="empty" style="padding:28px">لا توجد ملفات غير مسجلة في مجلدات المعيار ${std.ordinal} ✓<div class="muted" style="font-size:13px;margin-top:6px">فُحص ${res.folders} مجلد</div></div>`;
    const m = MW.modal(`ملفات Drive غير المسجلة <span class="muted" style="font-size:14px">· المعيار ${std.ordinal}</span>`, body, {});
    m.el.querySelectorAll('.di-grp').forEach(g => {
      g.querySelector('.di-go').onclick = async () => {
        const code = g.dataset.code || (g.querySelector('.di-to') || {}).value;
        if (!code) return MW.toast('اختر المؤشر أولًا', '', 'warn');
        const ind = MW.byCode[code];
        const pick = [...g.querySelectorAll('input[type=checkbox]:checked')].map(c => files.find(f => f.id === c.dataset.id)).filter(Boolean);
        if (!pick.length) return MW.toast('حدّد ملفًا واحدًا على الأقل', '', 'warn');
        const out = [];
        try {
          for (let k = 0; k < pick.length; k++) out.push(await fileOf(pick[k], p => MW.busy(`تنزيل ${k + 1}/${pick.length}: ${pick[k].name}`, 100 * (k + p) / pick.length)));
        } catch (e) { MW.toast('تعذر تنزيل الملف من Drive', e.message, 'bad'); return; }
        finally { MW.busy(false); }
        m.close();
        Organizer.addEvidence(ind, evs, onDone, null, out, { driveIds: pick.map(f => f.id) });
      };
    });
  }
  window.DriveImport = { open };
})();
