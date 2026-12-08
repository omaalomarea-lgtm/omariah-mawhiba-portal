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
    if (opts.line !== 'none') {
      g.strokeStyle = GOLD; g.lineWidth = 0.7;
      const ly = opts.line === 'top' ? 1 : opts.hPt - 1;
      g.beginPath(); g.moveTo(pad, ly); g.lineTo(opts.wPt - pad, ly); g.stroke();
    }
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
        if (!imgCache[key]) imgCache[key] = await out.embedPng(await canvasPng(band({ wPt: W, hPt: headH, right: o.school, center: prevTag ? 'من العام الدراسي السابق' : '', left: 'المعيار ' + String(o.indicator).split('.')[0] + ' · المؤشر ' + o.indicator, line: 'bottom' })));
        pg.drawImage(imgCache[key], { x: 0, y: H - headH, width: W, height: headH });
      }
      if (o.footer || o.pageNumbers) {
        // الجزء الثابت (التاريخ والخط) يُضمَّن مرة واحدة، والجزء المتغير (المعتمِد ورقم الصفحة) شريط صغير لكل صفحة
        const fk = 'f' + W;
        if (!imgCache[fk]) imgCache[fk] = await out.embedPng(await canvasPng(band({ wPt: W, hPt: footH, right: o.footer && mode !== 'previous' ? dateTxt : '', line: 'top' })));
        pg.drawImage(imgCache[fk], { x: 0, y: 0, width: W, height: footH });
        const left = [o.footer && o.approvedBy ? 'اعتمده: ' + o.approvedBy : '', o.pageNumbers ? 'صفحة ' + (i + 1) + ' من ' + n : ''].filter(Boolean).join('  ·  ');
        if (left) {
          const lw = Math.min(W / 2 - 10, 250), lk = 'l' + lw + '|' + left;
          if (!imgCache[lk]) imgCache[lk] = await out.embedPng(await canvasPng(band({ wPt: lw, hPt: footH, left, line: 'none' })));
          pg.drawImage(imgCache[lk], { x: 0, y: 0, width: lw, height: footH });
        }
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
  // الختم والتوقيع: تصغير مرة واحدة إلى دقة طباعة كافية (≈300 نقطة/بوصة لعرض الختم الفعلي) بدل تضمين الصورة الأصلية الكبيرة في كل ملف
  const pngCache = new Map();
  async function toPng(src, maxPx) {
    maxPx = maxPx || 560; const key = maxPx + '|' + src.length + '|' + src.slice(-64);
    if (pngCache.has(key)) return pngCache.get(key);
    const img = await loadImg(src); const k = Math.min(1, maxPx / Math.max(img.width, img.height));
    let out = src;
    if (k < 1 || !/^data:image\/png/.test(src)) {
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, cv.width, cv.height); out = cv.toDataURL('image/png');
    }
    pngCache.set(key, out); return out;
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

  // ─── ختم/توقيع/تاريخ على كل صفحات ملف جاهز (التصدير النهائي) ─────────
  // o: {stamp:{on,src,x,y,size,opacity}, sign:{…}, date:{on,text,x,y,size,opacity}, skip:Set(أرقام صفحات تُستثنى، تبدأ من 0)}
  // x,y: موضع الزاوية العليا اليسرى كنسبة من عرض/ارتفاع الصفحة؛ size: عرض العنصر كنسبة من البعد الأصغر للصفحة
  function dateCanvas(text, color) {
    const sc = 6, h = 16; const g0 = document.createElement('canvas').getContext('2d');
    g0.font = '700 10px "IBM Plex Sans Arabic",sans-serif'; const w = Math.ceil(g0.measureText(text).width) + 12;
    const cv = document.createElement('canvas'); cv.width = w * sc; cv.height = h * sc;
    const g = cv.getContext('2d'); g.scale(sc, sc); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 10px "IBM Plex Sans Arabic",sans-serif'; g.fillStyle = color || '#0b2a5b'; g.fillText(text, w / 2, h / 2 + .5);
    return cv;
  }
  async function overlayAll(bytes, o, onProgress) {
    await MW.fontsReady();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const items = [];
    for (const k of ['stamp', 'sign']) { const it = o[k]; if (it && it.on && it.src) items.push({ it, img: await doc.embedPng(MW.dataUrlToBytes(await toPng(it.src, 700))) }); }
    if (o.date && o.date.on && o.date.text) items.push({ it: o.date, img: await doc.embedPng(await canvasPng(dateCanvas(o.date.text, o.date.color))) });
    const pages = doc.getPages();
    pages.forEach((pg, i) => {
      if (o.skip && o.skip.has(i)) return;
      const { width: W, height: H } = pg.getSize(); const base = Math.min(W, H);
      for (const { it, img } of items) {
        const w = it.size * base, h = w * img.height / img.width;
        const x = Math.min(Math.max(0, it.x * W), W - w), yTop = Math.min(Math.max(0, it.y * H), H - h);
        pg.drawImage(img, { x, y: H - yTop - h, width: w, height: h, opacity: it.opacity });
      }
      onProgress && i % 25 === 0 && onProgress(i, pages.length);
    });
    return { bytes: await doc.save({ useObjectStreams: true }), pages: pages.length };
  }

  // ─── إزالة الختم والتوقيع المضافَين من البوابة ─────────────────────
  // البوابة تضع الختم والتوقيع صورًا (PNG شفافة) فوق الصفحة الأصلية دون دمجها فيها، فيمكن حذف أوامر رسمها.
  // لا يُمس ما هو داخل الصفحة الأصلية (مثل ختم ممسوح ضوئيًا في الورقة نفسها).
  async function stripSeal(bytes, onlyPages) {
    const { PDFName, PDFRawStream, decodePDFRawStream } = PDFLib;
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true }); let removed = 0;
    const pages = doc.getPages();
    for (let i = 0; i < pages.length; i++) {
      if (onlyPages && !onlyPages.has(i)) continue;
      const node = pages[i].node; const res = node.Resources(); if (!res) continue;
      const xo = res.lookup(PDFName.of('XObject')); if (!xo) continue;
      const seal = new Set();
      for (const [name, ref] of xo.entries()) {
        const o = doc.context.lookup(ref); if (!o || !o.dict) continue;
        const d = o.dict; if (String(d.get(PDFName.of('Subtype'))) !== '/Image') continue;
        const filt = String(d.get(PDFName.of('Filter')) || '');
        if (/DCT/.test(filt) || !d.get(PDFName.of('SMask'))) continue; // صور الصفحات JPEG بلا شفافية
        const w = +String(d.get(PDFName.of('Width'))), h = +String(d.get(PDFName.of('Height'))), ar = w / h;
        const underLabel = h === 52 && ar > 2; // سطر التاريخ الصغير المطبوع تحت الختم
        if (!underLabel && (ar < 0.35 || ar > 3.6)) continue; // الترويسة والتذييل أشرطة عريضة
        seal.add(name.asString().slice(1));
      }
      if (!seal.size) continue;
      let cs = node.Contents(); const arr = cs && cs.asArray ? cs.asArray() : [node.get(PDFName.of('Contents'))];
      let text = '';
      for (const r of arr) { const st = doc.context.lookup(r); if (!st) continue; const raw = st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents(); text += new TextDecoder('latin1').decode(raw) + '\n'; }
      const esc = n => n.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
      const re = new RegExp('q\\s+(?:/\\S+\\s+gs\\s+)?(?:(?:[-+\\d.]+\\s+){6}cm\\s+)+/(' + [...seal].map(esc).join('|') + ')\\s+Do\\s+Q', 'g');
      const out = text.replace(re, () => { removed++; return ''; });
      if (out !== text) node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(Uint8Array.from(out, c => c.charCodeAt(0) & 255))));
    }
    return { bytes: await doc.save({ useObjectStreams: true }), removed };
  }

  // ─── تصاميم الفواصل: الأزرق الحالي + تنسيقات فاتحة ───────────────
  const DIV_THEMES = {
    navy:   { name: 'الكحلي الرسمي', dark: true,  head: ['#0b2a5b', '#123d7a'], accent: '#b8924a', label: '#c9d6ef', stdc: '#e8c98a', stdt: '#ffffff', code: '#0b2a5b', mark: '#ffffff', foot: '#0b2a5b', footTxt: '#c9d6ef', page: '#ffffff' },
    sky:    { name: 'سماوي فاتح',    head: ['#e6f1fc', '#d3e6fa'], accent: '#3b82c4', label: '#4a6a8f', stdc: '#2c6aa8', stdt: '#12355e', code: '#1f5f9e', mark: '#1f5f9e', foot: '#eaf3fd', footTxt: '#3f5f86', page: '#ffffff' },
    mint:   { name: 'أخضر العمرية',  head: ['#e4f5f1', '#d2eee7'], accent: '#7cc242', label: '#4f7a72', stdc: '#0e7c74', stdt: '#0b4f4a', code: '#0e7c74', mark: '#0e7c74', foot: '#e9f6f3', footTxt: '#3e6f67', page: '#ffffff' },
    sand:   { name: 'رملي ذهبي',     head: ['#faf3e6', '#f3e6cc'], accent: '#b8924a', label: '#7a6440', stdc: '#9a7433', stdt: '#4a3a1c', code: '#8a6427', mark: '#b8924a', foot: '#faf4e8', footTxt: '#7a6440', page: '#fffdf9' },
    lilac:  { name: 'بنفسجي هادئ',   head: ['#f1edfb', '#e4dcf7'], accent: '#7c62c9', label: '#685b8f', stdc: '#5b45a8', stdt: '#2f2463', code: '#5b45a8', mark: '#5b45a8', foot: '#f3f0fb', footTxt: '#5e5285', page: '#ffffff' },
    pearl:  { name: 'أبيض بسيط',     head: ['#ffffff', '#ffffff'], accent: '#0b2a5b', label: '#6b768f', stdc: '#0b2a5b', stdt: '#1d2740', code: '#0b2a5b', mark: '#0b2a5b', foot: '#ffffff', footTxt: '#6b768f', page: '#ffffff', line: true }
  };
  const divTheme = () => { const k = localStorage.getItem('mw.divTheme'); return DIV_THEMES[k] ? k : 'navy'; };
  const setDivTheme = k => { if (DIV_THEMES[k]) localStorage.setItem('mw.divTheme', k); };

  // ─── صفحة فاصل المؤشر (المعيار + رقم المؤشر واسمه فقط) ─────────────
  async function dividerCanvas(ind, items, o) {
    await MW.fontsReady(); o = o || {};
    const T = DIV_THEMES[o.theme] || DIV_THEMES[divTheme()];
    const W = 1240, H = 1754; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl';
    g.fillStyle = T.page; g.fillRect(0, 0, W, H);
    const hg = g.createLinearGradient(0, 0, W, 520); hg.addColorStop(0, T.head[0]); hg.addColorStop(1, T.head[1]);
    g.fillStyle = hg; g.fillRect(0, 0, W, 520);
    g.fillStyle = T.accent; g.fillRect(0, 520, W, T.line ? 4 : 10);
    g.globalAlpha = T.dark ? .07 : .06; g.fillStyle = T.mark; g.font = '900 420px "Tajawal",sans-serif'; g.textAlign = 'left'; g.fillText(ind.code, 40, 470); g.globalAlpha = 1;
    const [om, mw] = await Promise.all([loadImg(BRAND.omariah), loadImg(BRAND.mawhiba)]);
    const chip = (x, y, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 22) : g.rect(x, y, w, h); g.fill(); if (!T.dark) { g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 2; g.stroke(); } };
    chip(W - 90 - 200, 60, 200, 200); g.drawImage(om, W - 90 - 200 + 25, 60 + (200 - 150 * om.height / om.width) / 2, 150, 150 * om.height / om.width);
    chip(90, 60, 320, 200); { const w = 270, h = w * mw.height / mw.width; g.drawImage(mw, 90 + 25, 60 + (200 - h) / 2, w, h); }
    g.textAlign = 'center'; g.fillStyle = T.label; g.font = '600 22px "IBM Plex Sans Arabic"';
    g.fillText(o.school || MW.cfg.school.name, W / 2, 140); g.fillText('ملف الشراكة مع «موهبة»', W / 2, 176); g.fillText('المرحلة الابتدائية', W / 2, 210);
    g.fillStyle = T.stdc; g.font = '700 34px "IBM Plex Sans Arabic"';
    g.fillText('المعيار ' + ind._std.ordinal + ' (' + ind._std.number + ')', W / 2, 330);
    g.fillStyle = T.stdt; g.font = '800 40px "Tajawal"';
    wrap(g, ind._std.title, W - 240, '800 40px "Tajawal"').slice(0, 2).forEach((l, i) => g.fillText(l, W / 2, 392 + i * 52));
    const tl = wrap(g, ind.title, W - 220, '700 46px "IBM Plex Sans Arabic"').slice(0, 5);
    const blockH = 200 + 40 + tl.length * 66 + 120;
    let y = 530 + Math.max(60, (H - 96 - 530 - blockH) / 2);
    g.fillStyle = '#8a94ad'; g.font = '700 34px "IBM Plex Sans Arabic"'; g.fillText('المؤشر', W / 2, y); y += 190;
    g.fillStyle = T.code; g.font = '900 190px "Tajawal"'; g.fillText(ind.code, W / 2, y);
    g.fillStyle = T.accent; g.fillRect(W / 2 - 140, y + 34, 280, 7); y += 120;
    g.fillStyle = '#1d2740'; g.font = '700 46px "IBM Plex Sans Arabic"';
    tl.forEach((l, i) => g.fillText(l, W / 2, y + i * 66));
    // تذييل: المعيار والمؤشر فقط
    g.fillStyle = T.foot; g.fillRect(0, H - 90, W, 90); g.fillStyle = T.accent; g.fillRect(0, H - 96, W, T.line ? 3 : 6);
    g.textAlign = 'center'; g.fillStyle = T.footTxt; g.font = '600 22px "IBM Plex Sans Arabic"';
    g.fillText('المعيار ' + ind._std.ordinal + ' · فاصل المؤشر ' + ind.code, W / 2, H - 38);
    return cv;
  }

  // ─── منتقي تصميم الفواصل (يُحفظ على الجهاز ويُطبّق في التصدير والعرض) ───
  function themePicker(id) {
    const cur = divTheme();
    return `<div class="th-pick" id="${id}">${Object.entries(DIV_THEMES).map(([k, t]) => `<button type="button" class="th-opt ${k === cur ? 'on' : ''}" data-th="${k}" title="${t.name}"><span class="sw" style="background:linear-gradient(180deg,${t.head[0]} 0 42%,${t.accent} 42% 47%,${t.page} 47% 86%,${t.foot} 86%);${t.line || !t.dark ? 'border:1px solid #d6dbe6' : ''}"><b style="color:${t.code}">1.1</b></span><span class="nm">${t.name}</span></button>`).join('')}</div>`;
  }
  function bindThemePicker(root, onChange) {
    root.querySelectorAll('.th-opt').forEach(b => b.onclick = () => { setDivTheme(b.dataset.th); root.querySelectorAll('.th-opt').forEach(x => x.classList.toggle('on', x === b)); onChange && onChange(b.dataset.th); });
  }

  /** صفوف الفهرس التقديرية من بيانات الشواهد (للعرض على اللجنة): غلاف + فهرس + [فاصل + شواهد] */
  function frontRows(std, evs) {
    const nIdx = Math.max(1, Math.ceil(std.indicators.length / 34)); let pg = 2 + nIdx;
    const rows = std.indicators.map(ind => {
      const mine = evs.filter(e => e.indicator === ind.code); const n = mine.reduce((t, e) => t + (+e.pages || 1), 0);
      const r = { code: 'م' + std.number + '-ف' + ind.code.split('.')[1], ind: ind.code, title: ind.title, pages: n };
      if (n) { r.from = pg; r.to = pg + n; pg += n + 1; }
      return r;
    });
    const withEv = rows.filter(r => r.pages).length;
    return { rows, stats: { pages: rows.reduce((t, r) => t + r.pages, 0), total: pg - 1, pct: Math.round(100 * withEv / std.indicators.length) } };
  }

  // ─── غلاف المعيار وفهرسه (بتنسيق الملفات القديمة) ────────────────
  const TEAL = '#0e7c74', LEAF = '#7cc242', INK = '#1d2740', MUTE = '#6b768f', RULE = '#d9e3e2';
  function pageFoot(g, W, H, right, left) {
    g.fillStyle = RULE; g.fillRect(90, H - 100, W - 180, 2);
    g.font = '500 20px "IBM Plex Sans Arabic"'; g.fillStyle = MUTE;
    g.textAlign = 'right'; g.fillText(right, W - 90, H - 62);
    g.textAlign = 'left'; g.fillText(left, 90, H - 62);
  }
  /** stats: {pages, files, total, pct} */
  async function coverCanvas(std, stats, o) {
    await MW.fontsReady(); o = o || {};
    const W = 1240, H = 1754; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const om = await loadImg(BRAND.omariah); const lw = 330, lh = lw * om.height / om.width;
    g.drawImage(om, (W - lw) / 2, 430, lw, lh);
    let y = 430 + lh + 80; g.textAlign = 'center';
    g.fillStyle = TEAL; g.font = '800 34px "IBM Plex Sans Arabic"'; g.fillText('مدارس العمرية الأهلية', W / 2, y);
    y += 82; g.fillStyle = MUTE; g.font = '500 27px "IBM Plex Sans Arabic"';
    g.fillText('ملف شواهد معايير اعتماد موهبة ' + (o.year || new Date().getFullYear()) + ' · المرحلة الابتدائية', W / 2, y);
    y += 108; g.fillStyle = INK; g.font = '800 58px "IBM Plex Sans Arabic"'; g.fillText('المعيار ' + std.number, W / 2, y);
    wrap(g, std.title, W - 260, '800 58px "IBM Plex Sans Arabic"').slice(0, 2).forEach((l, i) => g.fillText(l, W / 2, y + 74 * (i + 1)));
    y += 74 * Math.min(2, wrap(g, std.title, W - 260, '800 58px "IBM Plex Sans Arabic"').length) + 70;
    const boxes = [
      { v: std.weight + '%', l: 'الوزن النسبي', w: 220 },
      { v: stats.pct + '%', l: 'نسبة الإنجاز (مؤشرات بشواهد)', w: 340 },
      { v: String(stats.pages), l: 'صفحة شواهد · ' + stats.total + ' صفحة', w: 230 }
    ];
    const gap = 34, tw = boxes.reduce((s, b) => s + b.w, 0) + gap * 2; let x = (W + tw) / 2;
    for (const b of boxes) {
      x -= b.w; g.strokeStyle = RULE; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(x, y, b.w, 152, 16) : g.rect(x, y, b.w, 152); g.stroke();
      g.textAlign = 'center'; g.fillStyle = TEAL; g.font = '800 40px "IBM Plex Sans Arabic"'; g.fillText(b.v, x + b.w / 2, y + 66);
      g.fillStyle = MUTE; g.font = '500 19px "IBM Plex Sans Arabic"'; g.fillText(b.l, x + b.w / 2, y + 116);
      x -= gap;
    }
    pageFoot(g, W, H, 'الصفحة 1', 'المرحلة الابتدائية');
    return cv;
  }
  /** rows: [{code, title, pages, from, to}] — فهرس المؤشرات (صفحة أو أكثر) */
  async function indexCanvases(std, rows, o) {
    await MW.fontsReady(); o = o || {};
    const W = 1240, H = 1754, per = 34, out = [];
    for (let k = 0; k < Math.max(1, Math.ceil(rows.length / per)); k++) {
      const pageNo = (o.firstPage || 2) + k;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.direction = 'rtl'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = LEAF; g.beginPath(); g.roundRect ? g.roundRect(W - 96, 80, 8, 76, 4) : g.rect(W - 96, 80, 8, 76); g.fill();
      g.textAlign = 'right'; g.fillStyle = TEAL; g.font = '700 26px "IBM Plex Sans Arabic"';
      g.fillText('[المعيار: ' + std.number + ' | فهرس المؤشرات | رقم الصفحة: ' + pageNo + ']', W - 120, 128);
      g.fillStyle = INK; g.font = '800 36px "IBM Plex Sans Arabic"'; g.fillText('فهرس شواهد المعيار ' + std.number + ': ' + std.title, W - 90, 218);
      // الجدول
      const x1 = W - 90, x0 = 90, cCode = 120, cCnt = 110, cPg = 150, top = 262, rh = 48;
      const cols = [x1, x1 - cCode, x0 + cCnt + cPg, x0 + cPg, x0];
      const head = ['الرمز', 'المؤشر', 'الشواهد', 'الصفحة'];
      const list = rows.slice(k * per, (k + 1) * per);
      const bottom = top + rh * (list.length + 1);
      g.fillStyle = '#f6faf9'; g.fillRect(x0, top, x1 - x0, rh);
      g.strokeStyle = RULE; g.lineWidth = 2; g.strokeRect(x0, top, x1 - x0, bottom - top);
      for (let i = 1; i <= list.length; i++) { g.beginPath(); g.moveTo(x0, top + rh * i); g.lineTo(x1, top + rh * i); g.stroke(); }
      for (let c = 1; c < 4; c++) { g.beginPath(); g.moveTo(cols[c], top); g.lineTo(cols[c], bottom); g.stroke(); }
      g.font = '700 22px "IBM Plex Sans Arabic"'; g.fillStyle = INK;
      g.textAlign = 'right'; g.fillText(head[0], cols[0] - 14, top + 32); g.fillText(head[1], cols[1] - 16, top + 32);
      g.textAlign = 'center'; g.fillText(head[2], (cols[2] + cols[3]) / 2, top + 32); g.fillText(head[3], (cols[3] + cols[4]) / 2, top + 32);
      list.forEach((r, i) => {
        const yy = top + rh * (i + 1) + 32; g.fillStyle = INK; g.font = '500 21px "IBM Plex Sans Arabic"';
        g.textAlign = 'right'; g.fillText(r.code, cols[0] - 14, yy);
        let t = r.title; const maxW = cols[1] - cols[2] - 32;
        if (g.measureText(t).width > maxW) { while (t.length && g.measureText(t + '…').width > maxW) t = t.slice(0, -1); t += '…'; }
        g.fillText(t, cols[1] - 16, yy);
        g.textAlign = 'center'; g.fillText(r.pages ? String(r.pages) : '—', (cols[2] + cols[3]) / 2, yy);
        g.fillText(r.from ? (r.from === r.to ? String(r.from) : r.from + '-' + r.to) : '—', (cols[3] + cols[4]) / 2, yy);
      });
      pageFoot(g, W, H, 'مدارس العمرية الأهلية', 'المرحلة الابتدائية · ملف المعيار ' + std.number);
      out.push(cv);
    }
    return out;
  }
  async function canvasesPdf(cvs, title) {
    const doc = await PDFDocument.create(); if (title) doc.setTitle(title);
    for (const cv of cvs) { const jpg = await doc.embedJpg(await canvasJpg(cv, .92)); doc.addPage([595.28, 841.89]).drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 }); }
    return doc.save();
  }
  async function dividerPage(ind, items, o) {
    const cv = await dividerCanvas(ind, items, o);
    const doc = await PDFDocument.create(); doc.setTitle('فاصل المؤشر ' + ind.code);
    const jpg = await doc.embedJpg(await canvasJpg(cv, .9));
    doc.addPage([595.28, 841.89]).drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 });
    return { bytes: await doc.save(), canvas: cv };
  }
  /** دمج عدة ملفات PDF (بايتات) في ملف واحد بالترتيب */
  async function assemble(parts, onProgress, front) {
    const out = await PDFDocument.create(); const counts = []; let frontPages = 0;
    for (let i = 0; i < parts.length; i++) {
      onProgress && onProgress(i, parts.length);
      const src = await PDFDocument.load(parts[i], { ignoreEncryption: true });
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
      counts.push(src.getPageCount());
      if (i % 3 === 2) await new Promise(r => setTimeout(r));
    }
    // صفحات تمهيدية (غلاف وفهرس) تُبنى بعد معرفة أعداد الصفحات ثم تُدرج في البداية
    if (front) {
      const fb = await front(counts);
      if (fb) { const src = await PDFDocument.load(fb); const pp = await out.copyPages(src, src.getPageIndices()); pp.forEach((p, k) => out.insertPage(k, p)); frontPages = pp.length; }
    }
    return { bytes: await out.save({ useObjectStreams: true }), pages: out.getPageCount(), counts, frontPages };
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

  window.PDFK = { openDoc, mergeFiles, stampAll, referralCard, demoEvidence, Viewer, renderPage, cleanInk, fileToDataUrl, loadImg, dividerCanvas, dividerPage, assemble, coverCanvas, indexCanvases, canvasesPdf, overlayAll, stripSeal, dateCanvas, DIV_THEMES, divTheme, setDivTheme, themePicker, bindThemePicker, frontRows, canvasJpg, canvasPng };
})();
