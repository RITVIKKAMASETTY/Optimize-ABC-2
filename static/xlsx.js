"use strict";
/* Read .xlsx (all sheets) and .csv in the browser. No libraries: uses the built-in DecompressionStream. */
const toNum = v => { if (v === null || v === undefined || v === "") return NaN; return Number(String(v).trim().replace(/−/g,"-").replace(/^(-?\d+),(\d+)$/,"$1.$2")); };
function parseCsv(t){ const lines = t.split(/\r?\n/).filter(l => l.trim()); const sep = lines[0]?.includes(";") ? ";" : lines[0]?.includes("\t") ? "\t" : ",";
  return lines.map(l => l.split(sep).map(v => { const s = v.trim().replace(/^"|"$/g,""); return isFinite(toNum(s)) && s !== "" ? toNum(s) : s; })); }

async function readXlsx(buf){
  const dv = new DataView(buf), td = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not an .xlsx file");
  const files = {}; let p = dv.getUint32(e + 16, true);
  for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++){
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    files[td.decode(new Uint8Array(buf, p + 46, nl))] = {method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true)};
    p += 46 + nl + xl + cl;
  }
  const read = async name => { const f = files[name]; if (!f) return null;
    const data = new Uint8Array(buf, f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true), f.size);
    if (f.method === 0) return td.decode(data);
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); };
  const xml = async name => { const t = await read(name); return t ? new DOMParser().parseFromString(t, "application/xml") : null; };
  const shared = [...((await xml("xl/sharedStrings.xml"))?.getElementsByTagName("si") || [])].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join(""));
  const rels = {}; [...(await xml("xl/_rels/workbook.xml.rels")).getElementsByTagName("Relationship")].forEach(r => rels[r.getAttribute("Id")] = r.getAttribute("Target"));
  const book = {};
  for (const s of (await xml("xl/workbook.xml")).getElementsByTagName("sheet")){
    let t = rels[s.getAttribute("r:id")] || ""; t = t.replace(/^\//, ""); if (!t.startsWith("xl/")) t = "xl/" + t;
    const doc = await xml(t), rows = [];
    for (const row of doc.getElementsByTagName("row")){
      const ri = +row.getAttribute("r"), vals = [];
      for (const c of row.getElementsByTagName("c")){
        const col = c.getAttribute("r").match(/[A-Z]+/)[0].split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const type = c.getAttribute("t"), v = c.getElementsByTagName("v")[0];
        vals[col] = type === "s" ? shared[+v.textContent] : type === "inlineStr" ? [...c.getElementsByTagName("t")].map(x => x.textContent).join("")
          : v ? (isFinite(toNum(v.textContent)) ? toNum(v.textContent) : v.textContent) : null;
      }
      rows[ri - 1] = vals;
    }
    book[s.getAttribute("name")] = Array.from(rows, r => r || []);
  }
  return book;
}

