// Builds Ritvik_K_Internship_Report.docx from blocks.json (same content as the PDF).
// Run: DOCX_PATH=/path/to/node_modules/docx node make_docx.js   (needs the "docx" npm package)
const fs = require("fs"), path = require("path");
const D = require(process.env.DOCX_PATH || "docx");
const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, HeadingLevel,
        TabStopType, TableOfContents, Footer, PageNumber, LevelFormat, VerticalAlign, ShadingType } = D;
const HERE = __dirname, blocks = JSON.parse(fs.readFileSync(path.join(HERE, "blocks.json"), "utf8"));
const FONT = "Times New Roman", CW = 8504;          // content width in DXA (A4 minus 30 mm margins)
const pt = n => n * 2;                              // half-points

const runsOf = (rs, extra = {}) => rs.map(r => r.br ? new TextRun({ break: 1 }) : new TextRun({ ...runOpts(r), ...extra }));
// formatting is only written when it is on: some programs misread an explicit "off"
const on = v => v ? true : undefined;
const runOpts = r => ({ text: r.t, bold: on(r.b), italics: on(r.i), subScript: on(r.sub), superScript: on(r.sup),
  font: r.code ? "Courier New" : FONT, size: r.code ? pt(9.5) : undefined, color: r.link ? "2AA1D9" : undefined });

const titleStyle = {
  "t-small": { size: 12.5, before: 1500, after: 300, bold: true }, "t-big": { size: 19, before: 200, after: 800, bold: true },
  "t-at": { size: 12.5, before: 0, after: 500, bold: true }, "t-lab": { size: 11, before: 0, after: 1300 },
  "t-sub": { size: 11, before: 0, after: 200, bold: true }, "t-name": { size: 14, before: 0, after: 80, bold: true },
  "t-inst": { size: 10.5, before: 0, after: 1100 }, "t-guide": { size: 13, before: 0, after: 0, bold: true },
};
function titlePage(bs){
  return bs.map(b => { const s = titleStyle[b.cls] || { size: 11 };
    return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: s.before, after: s.after, line: 300 },
      children: b.runs.map(r => r.br ? new TextRun({ break: 1 }) : new TextRun({ ...runOpts(r), size: pt(s.size), bold: on(s.bold || r.b) })) }); });
}

function colWidths(rows, total){
  const n = rows[0].cells.length, len = Array(n).fill(4);
  rows.forEach(r => r.cells.forEach((c, j) => { len[j] = Math.max(len[j], c.map(x => x.t || "").join("").length); }));
  const w = len.map(l => Math.min(l, 34) + 3), s = w.reduce((a, b) => a + b, 0);
  const out = w.map(x => Math.round(x / s * total)); out[n - 1] += total - out.reduce((a, b) => a + b, 0); return out;
}
function table(b){
  const total = b.narrow ? 6400 : CW, widths = colWidths(b.rows, total), last = b.rows.length - 1;
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, rule = sz => ({ style: BorderStyle.SINGLE, size: sz, color: "000000" });
  const rows = b.rows.map((r, i) => new TableRow({ tableHeader: r.head, cantSplit: true, children: r.cells.map((c, j) => new TableCell({
    width: { size: widths[j], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    margins: { top: r.head ? 60 : 25, bottom: r.head ? 60 : 25, left: 100, right: 100 },
    borders: { top: i === 0 ? rule(12) : none, bottom: r.head ? rule(6) : (i === last ? rule(12) : none), left: none, right: none },
    children: [new Paragraph({ alignment: j === 0 ? AlignmentType.LEFT : AlignmentType.CENTER, spacing: { before: 0, after: 0, line: 240 }, keepNext: on(i < last),
      children: c.map(x => x.br ? new TextRun({ break: 1 }) : new TextRun({ ...runOpts(x), size: pt(10), bold: on(r.head || x.b) })) })] })) }));
  return [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 200, after: 80 }, children: runsOf(b.caption, { size: pt(10.5) }) }),
          new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, alignment: AlignmentType.CENTER, rows }),
          new Paragraph({ spacing: { before: 0, after: 120 }, children: [] })];
}
const img = (file, w, h) => new ImageRun({ type: "png", data: fs.readFileSync(path.join(HERE, file)), transformation: { width: Math.round(w), height: Math.round(h) } });

function flow(bs, first, breakFirst){
  const out = [];
  bs.forEach((b, k) => {
    if (b.type === "h1" && !b.numbered) out.push(new Paragraph({ style: "Front", pageBreakBefore: on(breakFirst && k === 0), children: [new TextRun(b.text)] }));
    else if (b.type === "h1") out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: on(first && k === 0), tabStops: [{ type: TabStopType.LEFT, position: 560 }],
      children: [new TextRun(`${b.num}\t${b.text}`)] }));
    else if (b.type === "h2") out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, tabStops: [{ type: TabStopType.LEFT, position: 560 }], children: [new TextRun(`${b.num}\t${b.text}`)] }));
    else if (b.type === "h3") out.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(b.text)] }));
    else if (b.type === "p") out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: b.cls.includes("first") || b.cls.includes("cont") ? 0 : 340 },
      children: runsOf(b.runs) }));
    else if (b.type === "ul") b.items.forEach(it => out.push(new Paragraph({ numbering: { reference: "bullets", level: 0 }, alignment: AlignmentType.JUSTIFIED,
      spacing: { before: 40, after: 40 }, children: runsOf(it) })));
    else if (b.type === "ol") b.items.forEach(it => out.push(new Paragraph({ numbering: { reference: "refs", level: 0 }, alignment: AlignmentType.LEFT,
      spacing: { before: 0, after: 140 }, children: runsOf(it) })));
    else if (b.type === "eq"){
      let w = b.w, h = b.h; if (w > 520){ h *= 520 / w; w = 520; }
      out.push(new Paragraph({ tabStops: [{ type: TabStopType.CENTER, position: CW / 2 }, { type: TabStopType.RIGHT, position: CW }], spacing: { before: 100, after: 100, line: 240 },
        children: [new TextRun("\t"), img(b.file, w, h), new TextRun(`\t${b.num}`)] }));
    }
    else if (b.type === "table") out.push(...table(b));
    else if (b.type === "fig"){
      const w = 560, h = b.h * w / b.w;
      out.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 }, children: [img(b.file, w, h)] }),
               new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 200 }, children: runsOf(b.caption, { size: pt(10.5) }) }));
    }
    else if (b.type === "sig") out.push(new Paragraph({ spacing: { before: 1300 }, children: b.runs.map(r => r.br ? new TextRun({ break: 1 }) : new TextRun({ ...runOpts(r), bold: true })) }));
    else if (b.type === "toc") out.push(new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }));
  });
  return out;
}

// front pages each on their own page, then the body starting on a new page
const children = [];
blocks.slice(1).forEach((pg, i) => {
  const isBody = pg.kind === "flow";
  const parts = flow(pg.blocks, isBody, i === 0);   // i === 0: declaration also starts a new page in viewers that ignore section breaks
  if (i > 0 && !isBody) parts.unshift(new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0 }, children: [] }));
  children.push(...parts);
});

const doc = new Document({
  creator: "Ritvik K", title: "Physics-Based Estimation of Oxygen Concentration from a Zirconia Sensor Using Optimized Diffusion Coefficients",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: pt(11) }, paragraph: { spacing: { line: 300, before: 0, after: 0 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: pt(15.5), bold: true }, paragraph: { spacing: { before: 420, after: 220 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: pt(12.5), bold: true }, paragraph: { spacing: { before: 300, after: 140 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: pt(11), bold: true }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 2 } },
      { id: "Front", name: "Front Heading", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: pt(15.5), bold: true }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
    ],
  },
  numbering: { config: [
    { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 260 } } } }] },
    { reference: "refs", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "[%1]", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 520, hanging: 520 } } } }] },
  ] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1814, bottom: 1701, left: 1701, right: 1701 } } }, children: titlePage(blocks[0].blocks) },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1814, bottom: 1701, left: 1701, right: 1701 }, pageNumbers: { start: 1 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
      children },
  ],
});
Packer.toBuffer(doc).then(buf => { fs.writeFileSync(path.join(HERE, "Ritvik_K_Internship_Report.docx"), buf); console.log("wrote Ritvik_K_Internship_Report.docx"); });
