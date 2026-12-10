/* تصدير جدول الزيارات الصفية (العينة المختارة) إلى PDF وWord بالديباجة الرسمية والشعارات */
(function () {
  'use strict';
  const GRADES = ['الثالث', 'الرابع', 'الخامس', 'السادس'];
  const SEP = ' / ', gOf = c => String(c || '').split(SEP)[0], sOf = c => String(c || '').split(SEP)[1] || '';
  const secLbl = c => sOf(c) ? ' · شعبة ' + sOf(c) : '';
  // إسنادات متعددة للمعلم مفصولة بـ « ؛ » تُفرد صفًّا لكل حصة
  const MS = ' ؛ ';
  const flat = list => list.flatMap(t => { const c = String(t.selectedClass || '').split(MS), p = String(t.selectedPeriod || '').split(MS), v = String(t.visited || '').split(MS), n = Math.max(c.length, p.length); return Array.from({ length: n }, (_, i) => ({ ...t, selectedClass: (c[i] || '').trim(), selectedPeriod: (p[i] || '').trim(), visited: ((v[i] || (n === 1 ? v[0] : '')) || 'لا').trim() })); });
  const PERIODS = [1, 2, 3, 4];
  const NAVY = '#0b2a5b', GOLD = '#b8924a', INK = '#1d2740', MUTED = '#5b6785', LINE = '#c9d1e3';
  const SUBJ = { 'لغتي': '#20b8ac', 'الرياضيات': '#c8a55f', 'العلوم': '#8b6cff', 'اللغة الإنجليزية': '#3b82f6' };
  const HEAD_R = ['المملكة العربية السعودية', 'وزارة التعليم', 'الإدارة العامة للتعليم بمنطقة الجوف'];
  const TITLE = 'جدول الزيارات الصفية — العينة المختارة';
  const COLS = ['م', 'اسم المعلم', 'التخصص', 'المادة', 'الصف', 'الشعبة', 'الحصة', 'تمت الزيارة', 'ملاحظات اللجنة'];

  function data(visits) {
    const sel = flat(visits).filter(t => t.selectedClass && t.selectedPeriod)
      .sort((a, b) => GRADES.indexOf(gOf(a.selectedClass)) - GRADES.indexOf(gOf(b.selectedClass)) || Number(sOf(a.selectedClass) || 0) - Number(sOf(b.selectedClass) || 0) || Number(a.selectedPeriod) - Number(b.selectedPeriod));
    const rows = sel.map((t, i) => [String(i + 1), t.name, t.specialization || '', t.coreSubject || '', 'الصف ' + gOf(t.selectedClass), sOf(t.selectedClass) ? 'شعبة ' + sOf(t.selectedClass) : '—', 'الحصة ' + t.selectedPeriod, t.visited === 'نعم' ? 'نعم' : '—', t.notes || '']);
    const cell = (g, p) => sel.filter(t => gOf(t.selectedClass) === g && String(t.selectedPeriod) === String(p));
    return { sel, rows, cell };
  }
  function meta() {
    const S = MW.S, school = MW.cfg.school.name + ' — سكاكا';
    const now = new Date();
    return { school, visit: 'الزيارة الميدانية: يوم ' + S.visit.day + ' ' + S.visit.dateHijri + 'هـ', printed: 'تاريخ الإصدار: ' + MW.hijri(now) + ' · ' + MW.greg(now) };
  }
  const fname = ext => 'جدول الزيارات الصفية - العينة المختارة.' + ext;

  // ─── PDF: رسم الصفحة على لوحة بدقة طباعة ثم تضمينها في PDF (يحفظ تشكيل العربية) ───
  async function pdf(visits) {
    const d = data(visits), m = meta();
    await MW.fontsReady();
    const W = 2339, H = 1654; // A4 أفقي بدقة 200 نقطة/بوصة
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.direction = 'rtl';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.strokeStyle = NAVY; g.lineWidth = 5; g.strokeRect(40, 40, W - 80, H - 80);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.strokeRect(54, 54, W - 108, H - 108);
    const [om, mw] = await Promise.all([PDFK.loadImg(BRAND.omariah), PDFK.loadImg(BRAND.mawhiba)]);
    // الديباجة
    g.textAlign = 'right'; g.fillStyle = INK;
    HEAD_R.concat([m.school]).forEach((t, i) => { g.font = (i === 3 ? '800 ' : '700 ') + '34px "Tajawal"'; g.fillText(t, W - 110, 128 + i * 46); });
    const oh = 190; g.drawImage(om, W / 2 - (oh * om.width / om.height) / 2, 84, oh * om.width / om.height, oh);
    const mh = 120; g.drawImage(mw, 110, 110, mh * mw.width / mw.height, mh);
    g.textAlign = 'left'; g.fillStyle = MUTED; g.font = '600 26px "IBM Plex Sans Arabic"'; g.direction = 'rtl';
    g.textAlign = 'center'; g.fillText('فصول الشراكة · المرحلة الابتدائية', 110 + (mh * mw.width / mw.height) / 2, 270);
    g.fillStyle = GOLD; g.fillRect(110, 318, W - 220, 4);
    // العنوان
    g.fillStyle = NAVY; g.font = '800 58px "Tajawal"'; g.textAlign = 'center'; g.fillText(TITLE, W / 2, 400);
    g.fillStyle = MUTED; g.font = '500 28px "IBM Plex Sans Arabic"'; g.fillText(m.visit + '   ·   ' + m.printed, W / 2, 452);

    // الجدول الأول: قائمة العينة
    const X0 = 110, X1 = W - 110, TW = X1 - X0;
    const ratios = [.05, .19, .12, .11, .1, .07, .08, .09, .19];
    const xs = []; let acc = X1; ratios.forEach(r => { xs.push([acc - r * TW, acc]); acc -= r * TW; });
    let y = 500; const rh = 58;
    function row(cells, head, alt) {
      g.fillStyle = head ? NAVY : alt ? '#f3f6fb' : '#fff'; g.fillRect(X0, y, TW, rh);
      cells.forEach((c, i) => {
        const [a, b] = xs[i]; g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(a, y, b - a, rh);
        g.fillStyle = head ? '#fff' : (i === 3 && SUBJ[c]) ? SUBJ[c] : INK;
        g.font = (head || i === 1 ? '700 ' : '500 ') + '27px "IBM Plex Sans Arabic"'; g.textAlign = 'center';
        let s = String(c); while (g.measureText(s).width > b - a - 20 && s.length > 2) s = s.slice(0, -2) + '…';
        g.fillText(s, (a + b) / 2, y + rh / 2 + 10);
      });
      y += rh;
    }
    row(COLS, true);
    if (d.rows.length) d.rows.forEach((r, i) => row(r, false, i % 2)); else row(['—', 'لم تُختر عينة بعد', '', '', '', '', '', '', ''], false);

    // الجدول الثاني: مصفوفة الصفوف × الحصص
    y += 40; g.fillStyle = NAVY; g.font = '800 34px "Tajawal"'; g.textAlign = 'right'; g.fillText('مصفوفة العينة: الصفوف × الحصص', X1, y); y += 22;
    const lw = 220, cw = (TW - lw) / 4, mrh = Math.min(76, (H - 260 - y) / 5);
    g.fillStyle = NAVY; g.fillRect(X0, y, TW, mrh);
    g.fillStyle = '#fff'; g.font = '700 27px "IBM Plex Sans Arabic"'; g.textAlign = 'center';
    g.fillText('الصف / الحصة', X1 - lw / 2, y + mrh / 2 + 10);
    PERIODS.forEach((p, i) => g.fillText('الحصة ' + p, X1 - lw - cw * i - cw / 2, y + mrh / 2 + 10));
    y += mrh;
    GRADES.forEach((gr, gi) => {
      g.fillStyle = gi % 2 ? '#f3f6fb' : '#fff'; g.fillRect(X0, y, TW, mrh);
      g.strokeStyle = LINE; g.strokeRect(X1 - lw, y, lw, mrh);
      g.fillStyle = INK; g.font = '700 28px "Tajawal"'; g.fillText('الصف ' + gr, X1 - lw / 2, y + mrh / 2 + 10);
      PERIODS.forEach((p, i) => {
        const a = X1 - lw - cw * (i + 1); g.strokeRect(a, y, cw, mrh);
        const ts = d.cell(gr, p);
        ts.forEach((t, k) => { g.fillStyle = SUBJ[t.coreSubject] || INK; g.font = '700 25px "IBM Plex Sans Arabic"'; g.fillText(t.name + ' · ' + t.coreSubject + secLbl(t.selectedClass), a + cw / 2, y + mrh / 2 + 9 + (k - (ts.length - 1) / 2) * 30); });
      });
      y += mrh;
    });
    // التواقيع
    const sy = H - 170; g.font = '700 28px "Tajawal"'; g.fillStyle = INK;
    [['مدير المدرسة', X1 - 300], ['رئيس فريق الزيارة', W / 2], ['عضو فريق الزيارة', X0 + 300]].forEach(([t, x]) => {
      g.textAlign = 'center'; g.fillText(t, x, sy); g.strokeStyle = '#8892aa'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(x - 170, sy + 70); g.lineTo(x + 170, sy + 70); g.stroke(); g.setLineDash([]);
      g.fillStyle = MUTED; g.font = '500 22px "IBM Plex Sans Arabic"'; g.fillText('الاسم والتوقيع', x, sy + 100); g.fillStyle = INK; g.font = '700 28px "Tajawal"';
    });

    const png = await new Promise(r => cv.toBlob(b => b.arrayBuffer().then(r), 'image/png'));
    const doc = await PDFLib.PDFDocument.create();
    const img = await doc.embedPng(png); const pw = 841.89, ph = 595.28;
    doc.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph });
    doc.setTitle(TITLE); doc.setAuthor(MW.cfg.school.name); doc.setCreator('بوابة شراكة موهبة — ' + MW.cfg.school.name);
    MW.download(await doc.save(), fname('pdf'));
  }

  // ─── Word: ملف ‎.docx‎ حقيقي (يفتح في Word وGoogle Docs وLibreOffice) ───
  const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // تخزين بلا ضغط — يكفي ويقبله Word
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
    });
    const csize = cen.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = parts.concat(cen, [new Uint8Array(e.buffer)]); const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; all.forEach(b => { out.set(b, p); p += b.length; }); return out;
  }
  const x = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hex = c => c.replace('#', '').toUpperCase();
  function run(t, o) { o = o || {}; return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${o.b ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${hex(o.color || INK)}"/><w:sz w:val="${o.sz || 22}"/><w:szCs w:val="${o.sz || 22}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`; }
  function para(content, o) { o = o || {}; return `<w:p><w:pPr><w:bidi/><w:spacing w:before="${o.before || 0}" w:after="${o.after || 0}"/><w:jc w:val="${o.jc || 'center'}"/></w:pPr>${content}</w:p>`; }
  function cell(content, o) { o = o || {}; return `<w:tc><w:tcPr>${o.w ? `<w:tcW w:w="${o.w}" w:type="pct"/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(o.fill)}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`; }
  const border = c => ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="6" w:color="${c}"/>`).join('');
  const table = (rows, b) => `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${b === false ? ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="nil"/>`).join('') : border('C9D1E3')}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr>${rows.map(r => `<w:tr>${r}</w:tr>`).join('')}</w:tbl>`;
  function img(rid, id, wPx, hPx, wCm) {
    const cx = Math.round(wCm * 360000), cy = Math.round(cx * hPx / wPx);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="logo${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="logo${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  const b64bytes = du => Uint8Array.from(atob(du.split(',')[1]), c => c.charCodeAt(0));

  async function word(visits) {
    const d = data(visits), m = meta();
    const [om, mw] = await Promise.all([PDFK.loadImg(BRAND.omariah), PDFK.loadImg(BRAND.mawhiba)]);
    const head = table([
      cell(HEAD_R.concat([m.school]).map(t => para(run(t, { b: true, sz: 24 }), { jc: 'right' })).join(''), { w: 1800 }) +
      cell(para(img('rIdOm', 1, om.width, om.height, 2.6)), { w: 1400 }) +
      cell(para(img('rIdMw', 2, mw.width, mw.height, 5)) + para(run('فصول الشراكة · المرحلة الابتدائية', { color: MUTED, sz: 18 })), { w: 1800 })
    ], false);
    const hdr = cols => cols.map(c => cell(para(run(c, { b: true, color: '#ffffff', sz: 21 })), { fill: NAVY })).join('');
    const listRows = [hdr(COLS)].concat(d.rows.length ? d.rows.map((r, i) => r.map((c, k) => cell(para(run(c, { b: k === 1 || (k === 3 && SUBJ[c]), color: k === 3 && SUBJ[c] ? SUBJ[c] : INK, sz: 21 })), { fill: i % 2 ? '#f3f6fb' : null })).join(''))
      : [cell(para(run('لم تُختر عينة بعد', { color: MUTED })), {}) + COLS.slice(1).map(() => cell(para(''), {})).join('')]);
    const mxRows = [hdr(['الصف / الحصة'].concat(PERIODS.map(p => 'الحصة ' + p)))].concat(GRADES.map((gr, gi) =>
      cell(para(run('الصف ' + gr, { b: true })), { fill: gi % 2 ? '#f3f6fb' : null, w: 1000 }) +
      PERIODS.map(p => cell(d.cell(gr, p).map(t => para(run(t.name + ' · ' + t.coreSubject + secLbl(t.selectedClass), { b: true, color: SUBJ[t.coreSubject] || INK, sz: 21 }))).join('') || para(''), { fill: gi % 2 ? '#f3f6fb' : null, w: 1000 })).join('')));
    const sig = table([['مدير المدرسة', 'رئيس فريق الزيارة', 'عضو فريق الزيارة'].map(t => cell(para(run(t, { b: true, sz: 24 })) + para(run('..............................', { color: '#8892aa' }), { before: 360 }) + para(run('الاسم والتوقيع', { color: MUTED, sz: 18 })), { w: 1666 })).join('')], false);
    const body = head + para(run(TITLE, { b: true, color: NAVY, sz: 40 }), { before: 200 }) + para(run(m.visit + '  ·  ' + m.printed, { color: MUTED, sz: 20 }), { after: 160 }) +
      table(listRows) + para(run('مصفوفة العينة: الصفوف × الحصص', { b: true, color: NAVY, sz: 28 }), { jc: 'right', before: 240, after: 80 }) + table(mxRows) + para('', { before: 300 }) + sig;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="0" w:footer="0" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdOm" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/omariah.png"/><Relationship Id="rIdMw" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/mawhiba.png"/></Relationships>' },
      { name: 'word/document.xml', data: doc },
      { name: 'word/media/omariah.png', data: b64bytes(BRAND.omariah) },
      { name: 'word/media/mawhiba.png', data: b64bytes(BRAND.mawhiba) }
    ];
    MW.download(zip(files), fname('docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  window.VisitsExport = { pdf, word, count: v => data(v).sel.length };
})();
