/* ══════════════════════════════════════════════════════════════════
   محرك المستندات: الدمج، الختم والتوقيع ورقة ورقة، الترويسة والتذييل،
   بطاقات الإحالة، والعارض المدمج — كله داخل المتصفح (pdf-lib + pdf.js)
   النص العربي يُرسم على Canvas ليتشكّل صحيحًا ثم يُضمَّن صورةً في PDF.
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const { PDFDocument } = PDFLib;
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const NAVY = '#0b2a5b', GOLD = '#b8924a';
  // تزويد pdf.js بالخطوط القياسية من الذاكرة (يعمل عند الفتح من القرص مباشرة)
  class StdFonts { async fetch({ filename }) { const b = (window.PDF_STD_FONTS || {})[filename]; if (!b) throw new Error('font ' + filename); return MW.b64ToBytes(b); } }
  // disableFontFace: رسم الحروف من خطوط الملف نفسه بدل خطوط النظام؛ يمنع تفكك العربية وتداخل الأرقام في ويندوز
  const openDoc = bytes => pdfjsLib.getDocument({ data: bytes.slice(0), StandardFontDataFactory: StdFonts, useSystemFonts: false, isEvalSupported: false, disableFontFace: true }).promise;

  // ─── أدوات الصور ───────────────────────────────────────────────
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذر قراءة الصورة')); i.src = src; }); }
  function fileToDataUrl(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
  async function canvasPng(cv) { return new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer()); }
  async function canvasJpg(cv, q) { return new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/jpeg', q || 0.9))).arrayBuffer()); }

  /** إزالة الخلفية الفاتحة/الشطرنجية من صورة ختم أو توقيع (يُبقي الحبر الملوّن والداكن) */
  async function cleanInk(dataUrl) {
    const img = await loadImg(dataUrl);
    const max = 1200, k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data;
    let minX = cv.width, minY = cv.height, maxX = 0, maxY = 0;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], gg = p[i + 1], b = p[i + 2];
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx - mn;
      const lum = 0.3 * r + 0.59 * gg + 0.11 * b;
      let a = Math.max(Math.min(255, (sat - 22) * 5), Math.min(255, (165 - lum) * 3));
      a = Math.max(0, Math.min(p[i + 3], a));
      p[i + 3] = a;
      if (a > 40) { const x = (i / 4) % cv.width, y = (i / 4 / cv.width) | 0; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    g.putImageData(d, 0, 0);
    if (maxX <= minX) return cv.toDataURL('image/png');
    const out = document.createElement('canvas'); out.width = maxX - minX + 1; out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(cv, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  // ─── دمج ملفات متعددة (PDF وصور) في PDF واحد ───────────────────
  async function mergeFiles(files, onProgress) {
    const out = await PDFDocument.create();
    for (let n = 0; n < files.length; n++) {
      const f = files[n];
      onProgress && onProgress(n, files.length, f.name);
      const buf = new Uint8Array(await f.arrayBuffer());
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name) || (buf[0] === 0x25 && buf[1] === 0x50);
      if (isPdf) {
        const src = await PDFDocument.load(buf, { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(p => out.addPage(p));
      } else {
        // أي صورة (JPG, PNG, JFIF, HEIC المدعوم, WEBP …) تُطبَّع عبر Canvas ثم تُوضع في صفحة A4
        const img = await loadImg(await fileToDataUrl(f));
        const cv = document.createElement('canvas'); const k = Math.min(1, 2400 / Math.max(img.width, img.height));
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
        const jpg = await out.embedJpg(await canvasJpg(cv, 0.88));
        const landscape = cv.width > cv.height;
        const W = landscape ? 841.89 : 595.28, H = landscape ? 595.28 : 841.89, m = 28;
        const s = Math.min((W - 2 * m) / cv.width, (H - 2 * m) / cv.height);
        const pg = out.addPage([W, H]);
        pg.drawImage(jpg, { x: (W - cv.width * s) / 2, y: (H - cv.height * s) / 2, width: cv.width * s, height: cv.height * s });
      }
    }
    return { bytes: await out.save(), pages: out.getPageCount() };
  }

  // ─── رسم شريط نصي عربي (ترويسة/تذييل) على Canvas ─────────────
  function band(opts) {
    // opts: {wPt, hPt, right, center, left, line:'bottom'|'top', color, sub}
    const scale = 4; const cv = document.createElement('canvas');
    cv.width = Math.round(opts.wPt * scale); cv.height = Math.round(opts.hPt * scale);
    const g = cv.getContext('2d'); g.scale(scale, scale); g.direction = 'rtl';
    const pad = 22, mid = opts.hPt / 2 + 1;
    g.textBaseline = 'middle';
    if (opts.right) { g.textAlign = 'right'; g.fillStyle = NAVY; g.font = '700 8.6px "IBM Plex Sans Arabic","Tajawal",sans-serif'; g.fillText(opts.right, opts.wPt - pad, mid); }
    if (opts.center) { g.textAlign = 'center'; g.fillStyle = opts.centerColor || '#9b1c1c'; g.font = '700 8.2px "IBM Plex Sans Arabic",sans-serif'; g.fillText(opts.center, opts.wPt / 2, mid); }
    if (opts.left) { g.textAlign = 'left'; g.fillStyle = '#41506e'; g.font = '600 7.8px "IBM Plex Sans Arabic",sans-serif'; g.direction = 'rtl'; g.fillText(opts.left, pad, mid); }
    g.strokeStyle = GOLD; g.lineWidth = 0.7;
    const ly = opts.line === 'top' ? 1 : opts.hPt - 1;
    g.beginPath(); g.moveTo(pad, ly); g.lineTo(opts.wPt - pad, ly); g.stroke();
    return cv;
  }

  /**
   * تطبيق الختم والتوقيع والترويسة/التذييل والترقيم على جميع الصفحات دفعة واحدة.
   * pos: {x,y,w} كنسب من عرض/ارتفاع الصفحة (أعلى-يمين المعاينة = نظام الإحداثيات على Canvas)
   */
  async function stampAll(srcBytes, o, onProgress) {
    const src = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    out.setTitle(o.title || 'شاهد معتمد'); out.setAuthor(o.school); out.setSubject('المؤشر ' + o.indicator + ' · الملف ' + o.fileNumber); out.setCreator('بوابة شراكة موهبة — ابتدائية العمرية الأهلية'); out.setProducer('pdf-lib'); out.setKeywords([o.indicator, 'موهبة', 'فصول الشراكة']);
    const n = src.getPageCount();
    const embedded = await out.embedPages(src.getPages());
    const stamp = o.stamp && o.stamp.enabled && o.stamp.src ? await out.embedPng(MW.dataUrlToBytes(await toPng(o.stamp.src))) : null;
    const sign = o.sign && o.sign.enabled && o.sign.src ? await out.embedPng(MW.dataUrlToBytes(await toPng(o.sign.src))) : null;
    const now = o.date || new Date();
    // خيار التاريخ المرن: today (تلقائي) · none (بدون) · custom (نص يكتبه المستخدم) · previous (وسم العام السابق — القاعدة 7)
    const mode = o.dateMode || (o.previousYear ? 'previous' : 'today');
    const prevTag = mode === 'previous' || o.previousYear;
    const dateTxt = mode === 'none' ? '' : mode === 'custom' ? (o.customDate ? 'التاريخ: ' + o.customDate : '') : mode === 'previous' ? 'من العام الدراسي السابق'
      : 'تاريخ الاعتماد: ' + MW.hijri(now) + ' (' + MW.hijriNum(now) + 'هـ) · ' + MW.greg(now);
    const shortDate = mode === 'today' ? MW.hijriNum(now) + 'هـ' : mode === 'custom' ? (o.customDate || '') : mode === 'previous' ? 'من العام الدراسي السابق' : '';
    let underImg = null;
    if (o.dateUnderStamp && shortDate && stamp) underImg = await out.embedPng(await canvasPng(labelCanvas(shortDate)));
    const headH = o.header ? 26 : 0, footH = (o.footer || o.pageNumbers) ? 24 : 0;
    const imgCache = {};
    for (let i = 0; i < n; i++) {
      onProgress && onProgress(i, n);
      const ep = embedded[i]; const W = ep.width, H = ep.height;
      const pg = out.addPage([W, H]);
      // تصغير المحتوى قليلًا لإفساح مكان الترويسة والتذييل دون تغطية أي نص
      const shrink = o.fit && (headH || footH);
      const s = shrink ? Math.min(1, (H - headH - footH - 6) / H, (W - 16) / W) : 1;
      const cw = W * s, ch = H * s;
      pg.drawPage(ep, { x: (W - cw) / 2, y: shrink ? footH + ((H - headH - footH) - ch) / 2 : 0, width: cw, height: ch });

      const applies = o.applyTo === 'all' || (o.applyTo === 'first' && i === 0) || (o.applyTo === 'last' && i === n - 1);
      if (applies) {
        for (const [img, p] of [[stamp, o.stamp], [sign, o.sign]]) {
          if (!img) continue;
          const w = p.w * W, h = w * img.height / img.width;
          pg.drawImage(img, { x: p.x * W, y: H - p.y * H - h, width: w, height: h, opacity: p.opacity });
          if (img === stamp && underImg) { const lw = underImg.width / 4, lh = underImg.height / 4; pg.drawImage(underImg, { x: p.x * W + (w - lw) / 2, y: H - p.y * H - h - lh - 1, width: lw, height: lh }); }
        }
      }
      if (o.header) {
        const key = 'h' + W;
        if (!imgCache[key]) imgCache[key] = await out.embedPng(await canvasPng(band({ wPt: W, hPt: headH, right: o.school, center: prevTag ? 'من العام الدراسي السابق' : '', left: 'المؤشر ' + o.indicator + ' · الملف ' + o.fileNumber + (o.title ? ' · ' + o.title : ''), line: 'bottom' })));
        pg.drawImage(imgCache[key], { x: 0, y: H - headH, width: W, height: headH });
      }
      if (o.footer || o.pageNumbers) {
        const cv = band({ wPt: W, hPt: footH, right: o.footer && mode !== 'previous' ? dateTxt : '', left: [o.footer && o.approvedBy ? 'اعتمده: ' + o.approvedBy : '', o.pageNumbers ? 'صفحة ' + (i + 1) + ' من ' + n : ''].filter(Boolean).join('  ·  '), line: 'top' });
        pg.drawImage(await out.embedPng(await canvasPng(cv)), { x: 0, y: 0, width: W, height: footH });
      }
      if (i % 4 === 3) await new Promise(r => setTimeout(r)); // إبقاء الواجهة متجاوبة
    }
    return { bytes: await out.save(), pages: n };
  }
  // نص صغير يُطبع تحت الختم (تاريخ أو وسم العام السابق)
  function labelCanvas(text) {
    const sc = 4, h = 13; const g0 = document.createElement('canvas').getContext('2d');
    g0.font = '700 8px "IBM Plex Sans Arabic",sans-serif'; const w = Math.ceil(g0.measureText(text).width) + 10;
    const cv = document.createElement('canvas'); cv.width = w * sc; cv.height = h * sc;
    const g = cv.getContext('2d'); g.scale(sc, sc); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 8px "IBM Plex Sans Arabic",sans-serif'; g.fillStyle = '#0b2a5b'; g.fillText(text, w / 2, h / 2 + .5);
    return cv;
  }
  async function toPng(src) {
    if (/^data:image\/png/.test(src)) return src;
    const img = await loadImg(src); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; cv.getContext('2d').drawImage(img, 0, 0); return cv.toDataURL('image/png');
  }

  // ─── بطاقة الإحالة الرسمية (A4) ────────────────────────────────
  async function referralCard(ind, ref, o) {
    await MW.fontsReady();
    const W = 1240, H = 1754; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    // إطار مزدوج
    g.strokeStyle = NAVY; g.lineWidth = 6; g.strokeRect(50, 50, W - 100, H - 100);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.strokeRect(66, 66, W - 132, H - 132);
    // الشعارات
    const [om, mw] = await Promise.all([loadImg(BRAND.omariah), loadImg(BRAND.mawhiba)]);
    g.drawImage(om, W - 110 - 150, 100, 150, 150 * om.height / om.width);
    g.drawImage(mw, 110, 125, 260, 260 * mw.height / mw.width);
    g.textAlign = 'center'; g.fillStyle = '#5b6785'; g.font = '500 24px "IBM Plex Sans Arabic"';
    g.fillText(o.school, W / 2, 150); g.fillText('ملف الشراكة مع مؤسسة «موهبة» · المرحلة الابتدائية', W / 2, 190);
    // العنوان
    g.fillStyle = NAVY; g.font = '800 76px "Tajawal"'; g.fillText('بطاقة إحالة', W / 2, 330);
    g.fillStyle = GOLD; g.fillRect(W / 2 - 90, 352, 180, 5);
    g.fillStyle = '#5b6785'; g.font = '500 25px "IBM Plex Sans Arabic"';
    g.fillText('توضع في مجلد المؤشر بدل ملف مقدَّم في مؤشر آخر، تحدد مكانه والجزء الخاص بهذا المؤشر', W / 2, 410);

    const src = ref.source || {};
    const srcInd = src.indicator ? MW.byCode[src.indicator] : null;
    const srcFiles = (src.files || []).map(n => { const f = srcInd && srcInd.files.find(x => x.number === n); return 'الملف ' + n + (f ? ' — ' + f.name : ''); });
    const el = ref.provesElement ? ind.elements.find(e => e.number === ref.provesElement) : null;
    const rows = [
      ['المؤشر الحالي', ind.code + ' — ' + ind.title],
      ['موضع البطاقة', 'الملف رقم ' + ref.fileSlot + ' في مجلد ' + ind.drivePath],
      ['الملف المُحال إليه', ref.label || '—'],
      ['العنصر الذي يثبته', el ? ('العنصر ' + el.number + ': ' + el.text) : '—'],
      ['مكان الملف الأصلي', srcInd ? ('المعيار ' + srcInd._std.ordinal + ' · المؤشر ' + srcInd.code + ' (' + srcInd.drivePath + ')') : (src.standard ? 'المعيار ' + src.standard : '—')],
      ['الملفات في المصدر', srcFiles.length ? srcFiles.join('، ') : '—'],
      ['الجزء الخاص بهذا المؤشر', ref.text]
    ];
    let y = 480; const x0 = 110, x1 = W - 110, labelW = 290;
    g.textAlign = 'right';
    for (const [k, v] of rows) {
      const lines = wrap(g, v, x1 - x0 - labelW - 40, '500 27px "IBM Plex Sans Arabic"');
      const h = Math.max(74, 26 + lines.length * 42);
      g.fillStyle = '#f3f6fc'; g.fillRect(x0, y, x1 - x0, h);
      g.fillStyle = NAVY; g.fillRect(x1 - labelW, y, labelW, h);
      g.fillStyle = '#fff'; g.font = '700 26px "IBM Plex Sans Arabic"'; g.fillText(k, x1 - 22, y + h / 2 + 9);
      g.fillStyle = '#1d2740'; g.font = '500 27px "IBM Plex Sans Arabic"';
      lines.forEach((ln, j) => g.fillText(ln, x1 - labelW - 24, y + 46 + j * 42));
      g.strokeStyle = '#dfe5f1'; g.lineWidth = 2; g.strokeRect(x0, y, x1 - x0, h);
      y += h + 12;
    }
    // التاريخ والاعتماد
    const now = o.date || new Date();
    y += 30; g.fillStyle = '#1d2740'; g.font = '600 26px "IBM Plex Sans Arabic"';
    g.fillText('تاريخ الإعداد: ' + MW.hijri(now) + ' — ' + MW.greg(now), x1, y);
    g.fillText('المسؤول: ' + (o.approvedBy || '................'), x1, y + 50);
    g.textAlign = 'center'; g.fillStyle = '#5b6785'; g.font = '600 24px "IBM Plex Sans Arabic"';
    g.fillText('الختم', 330, y + 10); g.fillText('التوقيع', 330 + 0, y + 10);
    if (o.stamp) { const st = await loadImg(o.stamp); const w = 300; g.globalAlpha = .9; g.drawImage(st, 170, y + 30, w, w * st.height / st.width); g.globalAlpha = 1; }
    if (o.signature) { const sg = await loadImg(o.signature); const w = 230; g.drawImage(sg, x1 - 330 - 115 + 115, y + 90, w, w * sg.height / sg.width); }
    // تذييل
    g.textAlign = 'center'; g.fillStyle = '#8a94ad'; g.font = '500 20px "IBM Plex Sans Arabic"';
    g.fillText('مرجع: الدليل الاسترشادي للزيارات الميدانية — القاعدة 11 وتعريف «بطاقة الإحالة»', W / 2, H - 92);

    const doc = await PDFDocument.create();
    doc.setTitle('بطاقة إحالة — ' + ind.code + ' — ' + (ref.label || '')); doc.setCreator('بوابة شراكة موهبة');
    const png = await doc.embedPng(await canvasPng(cv));
    const pg = doc.addPage([595.28, 841.89]); pg.drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 });
    return { bytes: await doc.save(), pages: 1, preview: cv.toDataURL('image/jpeg', .85) };
  }
  function wrap(g, text, maxW, font) {
    g.font = font; const words = String(text).split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }

  // ─── صفحة فاصل المؤشر الرسمية (القاعدة 11) ───────────────────────
  // items: [{number, title, pages, kind}] — الشواهد المرفقة تحت المؤشر بالترتيب
  async function dividerCanvas(ind, items, o) {
    await MW.fontsReady(); o = o || {};
    const W = 1240, H = 1754; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    // رأس كحلي متدرّج بشريط ذهبي
    const hg = g.createLinearGradient(0, 0, W, 520); hg.addColorStop(0, '#0b2a5b'); hg.addColorStop(1, '#123d7a');
    g.fillStyle = hg; g.fillRect(0, 0, W, 520);
    g.fillStyle = GOLD; g.fillRect(0, 520, W, 10);
    g.globalAlpha = .07; g.fillStyle = '#fff'; g.font = '900 420px "Tajawal",sans-serif'; g.textAlign = 'left'; g.fillText(ind.code, 40, 470); g.globalAlpha = 1;
    // الشعاران على بطاقتين بيضاوين
    const [om, mw] = await Promise.all([loadImg(BRAND.omariah), loadImg(BRAND.mawhiba)]);
    const chip = (x, y, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 22) : g.rect(x, y, w, h); g.fill(); };
    chip(W - 90 - 200, 60, 200, 200); g.drawImage(om, W - 90 - 200 + 25, 60 + (200 - 150 * om.height / om.width) / 2, 150, 150 * om.height / om.width);
    chip(90, 60, 320, 200); { const w = 270, h = w * mw.height / mw.width; g.drawImage(mw, 90 + 25, 60 + (200 - h) / 2, w, h); }
    g.textAlign = 'center'; g.fillStyle = '#c9d6ef'; g.font = '600 22px "IBM Plex Sans Arabic"';
    g.fillText(o.school || MW.cfg.school.name, W / 2, 140); g.fillText('ملف الشراكة مع «موهبة»', W / 2, 176); g.fillText('المرحلة الابتدائية', W / 2, 210);
    g.fillStyle = '#e8c98a'; g.font = '700 34px "IBM Plex Sans Arabic"';
    g.fillText('المعيار ' + ind._std.ordinal + ' (' + ind._std.number + ')', W / 2, 330);
    g.fillStyle = '#fff'; g.font = '800 40px "Tajawal"';
    wrap(g, ind._std.title, W - 240, '800 40px "Tajawal"').slice(0, 2).forEach((l, i) => g.fillText(l, W / 2, 392 + i * 52));
    // رقم المؤشر واسمه
    g.fillStyle = NAVY; g.font = '900 150px "Tajawal"'; g.fillText(ind.code, W / 2, 720);
    g.fillStyle = GOLD; g.fillRect(W / 2 - 120, 750, 240, 6);
    g.fillStyle = '#1d2740';
    const tl = wrap(g, ind.title, W - 220, '700 40px "IBM Plex Sans Arabic"');
    tl.slice(0, 4).forEach((l, i) => g.fillText(l, W / 2, 822 + i * 58));
    let y = 822 + Math.min(4, tl.length) * 58 + 40;
    // قائمة الشواهد المرفقة
    const x0 = 110, x1 = W - 110;
    g.textAlign = 'right'; g.fillStyle = NAVY; g.font = '800 32px "Tajawal"'; g.fillText('الشواهد المرفقة', x1, y);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y + 18); g.lineTo(x1, y + 18); g.stroke();
    y += 40;
    if (!items.length) {
      g.fillStyle = '#f4f6fb'; g.fillRect(x0, y, x1 - x0, 90); g.fillStyle = '#8a94ad'; g.textAlign = 'center'; g.font = '600 28px "IBM Plex Sans Arabic"';
      g.fillText(o.emptyText || 'لا توجد شواهد مرفوعة لهذا المؤشر بعد', W / 2, y + 56); y += 100;
    } else {
      const rowH = items.length > 12 ? 48 : 62, fs = items.length > 12 ? 23 : 27;
      items.slice(0, 18).forEach((it, k) => {
        g.fillStyle = k % 2 ? '#fff' : '#f4f6fb'; g.fillRect(x0, y, x1 - x0, rowH);
        g.fillStyle = it.kind === 'referral' ? '#0e8f86' : NAVY; g.fillRect(x1 - 84, y, 84, rowH);
        g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 ${fs}px "Tajawal"`; g.fillText(String(it.number).padStart(2, '0'), x1 - 42, y + rowH / 2 + fs / 3);
        g.textAlign = 'right'; g.fillStyle = '#1d2740'; g.font = `600 ${fs}px "IBM Plex Sans Arabic"`;
        let t = (it.kind === 'referral' ? 'بطاقة إحالة — ' : '') + (it.title || ''); while (g.measureText(t).width > x1 - x0 - 300 && t.length > 8) t = t.slice(0, -2);
        if (t !== (it.kind === 'referral' ? 'بطاقة إحالة — ' : '') + (it.title || '')) t += '…';
        g.fillText(t, x1 - 104, y + rowH / 2 + fs / 3);
        g.textAlign = 'left'; g.fillStyle = '#5b6785'; g.font = `600 ${fs - 3}px "IBM Plex Sans Arabic"`; if (it.pages) g.fillText(it.pages + ' صفحة', x0 + 18, y + rowH / 2 + fs / 3);
        y += rowH;
      });
      if (items.length > 18) { g.textAlign = 'center'; g.fillStyle = '#5b6785'; g.font = '600 22px "IBM Plex Sans Arabic"'; g.fillText('و' + (items.length - 18) + ' شواهد أخرى', W / 2, y + 34); }
    }
    // تذييل
    g.fillStyle = '#0b2a5b'; g.fillRect(0, H - 90, W, 90); g.fillStyle = GOLD; g.fillRect(0, H - 96, W, 6);
    g.textAlign = 'center'; g.fillStyle = '#c9d6ef'; g.font = '600 22px "IBM Plex Sans Arabic"';
    g.fillText('فاصل المؤشر ' + ind.code + ' · ' + (ind.drivePath || '') + ' · وفق القاعدة 11 من الدليل الاسترشادي للزيارات الميدانية', W / 2, H - 38);
    return cv;
  }
  async function dividerPage(ind, items, o) {
    const cv = await dividerCanvas(ind, items, o);
    const doc = await PDFDocument.create(); doc.setTitle('فاصل المؤشر ' + ind.code);
    const jpg = await doc.embedJpg(await canvasJpg(cv, .9));
    doc.addPage([595.28, 841.89]).drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 });
    return { bytes: await doc.save(), canvas: cv };
  }
  /** دمج عدة ملفات PDF (بايتات) في ملف واحد بالترتيب */
  async function assemble(parts, onProgress) {
    const out = await PDFDocument.create();
    for (let i = 0; i < parts.length; i++) {
      onProgress && onProgress(i, parts.length);
      const src = await PDFDocument.load(parts[i], { ignoreEncryption: true });
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
      if (i % 3 === 2) await new Promise(r => setTimeout(r));
    }
    return { bytes: await out.save({ useObjectStreams: true }), pages: out.getPageCount() };
  }

  // ─── مستند تجريبي (لوضع المحاكاة) ──────────────────────────────
  async function demoEvidence(ind, slot, o) {
    const W = 1240, H = 1754; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f4f7fc'; g.fillRect(0, 0, W, 230);
    const om = await loadImg(BRAND.omariah); g.drawImage(om, W - 220, 40, 140, 140 * om.height / om.width);
    g.textAlign = 'right'; g.fillStyle = NAVY; g.font = '800 46px "Tajawal"'; g.fillText(slot.label, W - 260, 110);
    g.fillStyle = '#5b6785'; g.font = '500 26px "IBM Plex Sans Arabic"'; g.fillText('المؤشر ' + ind.code + ' · ' + ind.title.slice(0, 60), W - 260, 165);
    g.fillStyle = '#c0392b'; g.font = '700 30px "IBM Plex Sans Arabic"'; g.textAlign = 'center';
    g.fillText('نسخة تجريبية لوضع المحاكاة — ليست شاهدًا حقيقيًا', W / 2, 300);
    g.textAlign = 'right'; g.fillStyle = '#1d2740'; g.font = '500 28px "IBM Plex Sans Arabic"';
    const cond = slot.file ? ('شرط القبول: ' + slot.file.acceptanceCondition) : ('إحالة: ' + (slot.referral && slot.referral.text));
    wrap(g, cond, W - 220, '500 28px "IBM Plex Sans Arabic"').forEach((l, i) => g.fillText(l, W - 110, 380 + i * 46));
    g.strokeStyle = '#dfe5f1'; g.lineWidth = 2;
    for (let r = 0; r < 14; r++) { const y = 620 + r * 64; g.strokeRect(110, y, W - 220, 64); g.fillStyle = '#9aa6c2'; g.font = '500 22px "IBM Plex Sans Arabic"'; g.fillText('البند ' + (r + 1), W - 130, y + 42); }
    const doc = await PDFDocument.create();
    const jpg = await doc.embedJpg(await canvasJpg(cv, .7));
    const pages = 1 + (Math.random() > .5 ? 1 : 0);
    for (let p = 0; p < pages; p++) doc.addPage([595.28, 841.89]).drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 });
    const raw = await doc.save();
    return stampAll(raw, { ...o, indicator: ind.code, fileNumber: slot.number, title: slot.label });
  }

  // ─── العارض المدمج ─────────────────────────────────────────────
  function Viewer(host) {
    host.innerHTML = `<div class="pdfv"><div class="pdfv-bar no-print">
      <button class="btn sm" data-a="prev">السابقة</button><span class="num" data-a="pg">—</span><button class="btn sm" data-a="next">التالية</button>
      <span style="width:12px"></span><button class="btn sm icon" data-a="out" title="تصغير">−</button><span class="num" data-a="zoom">100%</span><button class="btn sm icon" data-a="in" title="تكبير">+</button>
      <button class="btn sm" data-a="fit">ملاءمة العرض</button><button class="btn sm" data-a="all">كل الصفحات</button><span style="flex:1"></span><span data-a="extra"></span></div>
      <div class="pdfv-stage"><div class="pdfv-pages"></div></div></div>`;
    const stage = host.querySelector('.pdfv-stage'), pagesEl = host.querySelector('.pdfv-pages');
    let doc = null, page = 1, zoom = 1, fit = true, all = false, token = 0;
    const q = a => host.querySelector(`[data-a="${a}"]`);
    async function render() {
      if (!doc) return; const my = ++token;
      const list = all ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : [page];
      pagesEl.innerHTML = '';
      for (const n of list) {
        const p = await doc.getPage(n); if (my !== token) return;
        const base = p.getViewport({ scale: 1 });
        const sc = fit ? Math.max(.2, (stage.clientWidth - 60) / base.width) : zoom;
        const vp = p.getViewport({ scale: sc * (window.devicePixelRatio || 1) });
        const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
        cv.style.width = (vp.width / (window.devicePixelRatio || 1)) + 'px';
        pagesEl.appendChild(cv);
        await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        if (fit) zoom = sc;
      }
      q('pg').textContent = all ? `${doc.numPages} صفحة` : `${page} / ${doc.numPages}`;
      q('zoom').textContent = Math.round(zoom * 100) + '%';
    }
    q('prev').onclick = () => { if (page > 1) { page--; all = false; render(); } };
    q('next').onclick = () => { if (doc && page < doc.numPages) { page++; all = false; render(); } };
    q('in').onclick = () => { fit = false; zoom = Math.min(4, zoom * 1.2); render(); };
    q('out').onclick = () => { fit = false; zoom = Math.max(.3, zoom / 1.2); render(); };
    q('fit').onclick = () => { fit = true; render(); };
    q('all').onclick = () => { all = !all; render(); };
    const ro = new ResizeObserver(() => fit && render()); ro.observe(stage);
    host.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') q('next').click(); if (e.key === 'ArrowRight') q('prev').click(); });
    return {
      async open(bytes) { doc = await openDoc(bytes); page = 1; render(); return doc.numPages; },
      extra(html) { q('extra').innerHTML = html; },
      destroy() { ro.disconnect(); token++; }
    };
  }

  async function renderPage(bytes, n, width) {
    const doc = await openDoc(bytes);
    const p = await doc.getPage(Math.min(n, doc.numPages)); const base = p.getViewport({ scale: 1 });
    const sc = width / base.width * (window.devicePixelRatio || 1);
    const vp = p.getViewport({ scale: sc });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    return { canvas: cv, pages: doc.numPages, ratio: base.height / base.width };
  }

  window.PDFK = { openDoc, mergeFiles, stampAll, referralCard, demoEvidence, Viewer, renderPage, cleanInk, fileToDataUrl, loadImg, dividerCanvas, dividerPage, assemble, canvasJpg, canvasPng };
})();
