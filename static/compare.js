"use strict";
/* Compare A, B across fitted files. Standalone page: everything runs in the browser, saved in localStorage. */
const CORE = ["Sensor", "O₂ (%)", "A", "B"];
const PAL = ["#3987e5","#d95926","#199e70","#c98500","#d55181","#9085e9","#e66767","#6da7ec"];
const STORE = "o2compare.v1";
let COLS = CORE.slice(), ROWS = [];
const num = v => { if (v === null || v === undefined || v === "") return NaN; const n = Number(String(v).trim().replace(/−/g,"-").replace(/^(-?\d+),(\d+)$/,"$1.$2")); return n; };

/* ---------- storage ---------- */
function save(){ localStorage.setItem(STORE, JSON.stringify({COLS, ROWS})); }
function load(){ try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.COLS) { COLS = s.COLS; ROWS = s.ROWS; } } catch {} }

/* ---------- editable table ---------- */
function drawTable(){
  $("#etbl").innerHTML = `<thead><tr>${COLS.map(c => `<th class="${c==="Sensor"?"l":""}">${esc(c)}${CORE.includes(c) ? "" : ` <button class="del" data-col="${esc(c)}" title="Remove column">×</button>`}</th>`).join("")}<th></th></tr></thead>
    <tbody>${ROWS.map((r,i) => `<tr>${COLS.map(c => `<td class="${c==="Sensor"?"l":""}"><input data-i="${i}" data-c="${esc(c)}" value="${esc(r[c] ?? "")}"></td>`).join("")}
      <td><button class="del" data-row="${i}" title="Remove row">×</button></td></tr>`).join("") ||
      `<tr><td class="l" colspan="${COLS.length+1}" style="color:var(--muted)">No rows yet. Add rows, paste, import, or load the example.</td></tr>`}</tbody>`;
  document.querySelectorAll("#etbl input").forEach(inp => inp.addEventListener("input", () => {
    ROWS[+inp.dataset.i][inp.dataset.c] = inp.value; save(); redrawSoon(); }));
  document.querySelectorAll("#etbl [data-row]").forEach(b => b.onclick = () => { ROWS.splice(+b.dataset.row, 1); save(); drawAll(); });
  document.querySelectorAll("#etbl [data-col]").forEach(b => b.onclick = () => {
    const c = b.dataset.col; COLS = COLS.filter(x => x !== c); ROWS.forEach(r => delete r[c]); save(); drawAll(); });
}
let tmr; function redrawSoon(){ clearTimeout(tmr); tmr = setTimeout(drawAnalysis, 250); }
function drawAll(){ drawTable(); drawAnalysis(); }

$("#addRow").onclick = () => { const last = ROWS[ROWS.length-1]; ROWS.push({Sensor: last ? last.Sensor : ""}); save(); drawAll();
  const ins = document.querySelectorAll("#etbl tbody tr:last-child input"); if (ins[1]) ins[1].focus(); };
$("#addCol").onclick = () => { const c = $("#newCol").value.trim(); if (!c) return;
  if (!COLS.includes(c)) COLS.push(c); $("#newCol").value = ""; save(); drawAll(); };
$("#clr").onclick = () => { if (!ROWS.length || confirm("Remove all rows and extra columns?")) { COLS = CORE.slice(); ROWS = []; save(); drawAll(); } };
$("#ex").onclick = () => {
  const ex = {"PST-18": [[20,6.7793e-5,2.3985e-4],[40,3.9733e-5,2.0913e-4],[60,3.4623e-5,2.0015e-4],[80,3.224e-5,1.9468e-4],[94.5,3.1175e-5,1.9189e-4]],
              "PST-20": [[20,6.7953e-5,2.39925e-4],[40,3.9241e-5,2.0873e-4],[60,3.4448e-5,1.9943e-4],[80,3.2072e-5,1.9436e-4],[94.5,3.1106e-5,1.913e-4]]};
  for (const [s, rows] of Object.entries(ex)) for (const [c,a,b] of rows) ROWS.push({"Sensor":s, "O₂ (%)":c, "A":a, "B":b});
  save(); drawAll(); toast("Example added: PST-18 and PST-20 from combined_pst_values.xlsx");
};

/* ---------- paste from Excel (tab separated, first line = names) ---------- */
$("#doPaste").onclick = () => {
  const lines = $("#paste").value.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2){ $("#pasteMsg").textContent = "Paste a header line and at least one row."; return; }
  const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const head = lines[0].split(sep).map(h => h.trim());
  const map = head.map(h => mapName(h));
  map.forEach(c => { if (c && !COLS.includes(c)) COLS.push(c); });
  let n = 0;
  for (const l of lines.slice(1)){
    const v = l.split(sep), r = {};
    map.forEach((c,i) => { if (c) r[c] = (v[i] ?? "").trim(); });
    if (!r.Sensor) r.Sensor = $("#pasteSensor").value.trim();
    if (Object.values(r).some(x => x !== "")) { ROWS.push(r); n++; }
  }
  save(); drawAll(); $("#pasteMsg").textContent = `${n} rows added.`;
};
// Names typed in the sheet -> table columns. Only exact core names are mapped; anything else becomes its own column.
function mapName(h){
  const k = h.toLowerCase().replace(/\s+/g," ").trim();
  if (k === "sensor") return "Sensor";
  if (["o₂ (%)","o2 (%)","o2 %","o₂ %","o2","o₂"].includes(k)) return "O₂ (%)";
  if (["a","a value"].includes(k)) return "A";
  if (["b","b value"].includes(k)) return "B";
  return h || null;
}

/* ---------- import .xlsx / .csv in the browser ---------- */
let BOOK = null;   // {sheetName: rows[][]}
$("#xfile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    BOOK = f.name.toLowerCase().endsWith(".csv") ? {[f.name.replace(/\.csv$/i,"")]: parseCsv(await f.text())} : await readXlsx(await f.arrayBuffer());
    $("#xinfo").textContent = `${f.name} · ${Object.keys(BOOK).length} sheet(s)`;
    $("#impBox").classList.remove("hidden");
    $("#isheets").innerHTML = `<span class="note">Sheets to import:</span>` + Object.keys(BOOK).map(s =>
      `<label class="btn chip" style="gap:6px"><input type="checkbox" data-sheet="${esc(s)}" checked> ${esc(s)}</label>`).join("");
    fillImportCols();
  } catch(err){ $("#xinfo").textContent = "Could not read this file: " + err.message; }
};
$("#ihdr").onchange = fillImportCols;
function headerOf(){ const h = Math.max(1, +$("#ihdr").value || 1), names = new Set();
  Object.values(BOOK).forEach(rows => (rows[h-1] || []).forEach(v => { if (v !== null && v !== "") names.add(String(v).trim()); }));
  return [...names]; }
function fillImportCols(){
  const opts = `<option value="">Choose…</option>` + headerOf().map(n => `<option>${esc(n)}</option>`).join("");
  ["#iC","#iA","#iB"].forEach(s => $(s).innerHTML = opts);
}
$("#doImp").onclick = () => {
  const h = Math.max(1, +$("#ihdr").value || 1), cC = $("#iC").value, cA = $("#iA").value, cB = $("#iB").value;
  if (!cC || !cA || !cB){ $("#imsg").textContent = "Choose the O₂ %, A and B columns."; return; }
  const sheets = [...document.querySelectorAll("[data-sheet]")].filter(x => x.checked).map(x => x.dataset.sheet);
  let n = 0;
  for (const s of sheets){
    const rows = BOOK[s], head = (rows[h-1] || []).map(v => v === null ? "" : String(v).trim());
    const ix = name => head.indexOf(name);
    if (ix(cC) < 0 || ix(cA) < 0 || ix(cB) < 0) continue;
    for (const r of rows.slice(h)){
      const c = num(r[ix(cC)]), a = num(r[ix(cA)]), b = num(r[ix(cB)]);
      if (!isFinite(c) || !isFinite(a) || !isFinite(b)) continue;          // skips notes and empty rows
      const row = {"Sensor": s, "O₂ (%)": c, "A": a, "B": b};
      head.forEach((name, j) => { if (name && ![cC,cA,cB].includes(name) && isFinite(num(r[j]))) { if (!COLS.includes(name)) COLS.push(name); row[name] = num(r[j]); } });
      ROWS.push(row); n++;
    }
  }
  save(); drawAll(); $("#imsg").textContent = `${n} rows imported from ${sheets.length} sheet(s).`;
};
function parseCsv(t){ const lines = t.split(/\r?\n/).filter(l => l.trim()); const sep = lines[0]?.includes(";") ? ";" : lines[0]?.includes("\t") ? "\t" : ",";
  return lines.map(l => l.split(sep).map(v => { const s = v.trim().replace(/^"|"$/g,""); return isFinite(num(s)) && s !== "" ? num(s) : s; })); }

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
          : v ? (isFinite(num(v.textContent)) ? num(v.textContent) : v.textContent) : null;
      }
      rows[ri - 1] = vals;
    }
    book[s.getAttribute("name")] = Array.from(rows, r => r || []);
  }
  return book;
}

/* ---------- analysis ---------- */
function numericCols(){ return COLS.filter(c => !["A","B","Sensor"].includes(c) && ROWS.some(r => isFinite(num(r[c])))); }
function fillPlotControls(){
  const nx = numericCols(), keepX = $("#px").value, keepG = $("#pg").value;
  $("#px").innerHTML = nx.map(c => `<option${c===keepX?" selected":""}>${esc(c)}</option>`).join("") || `<option value="">(no number column)</option>`;
  $("#pg").innerHTML = COLS.filter(c => !["A","B"].includes(c)).map(c => `<option${c===(keepG||"Sensor")?" selected":""}>${esc(c)}</option>`).join("");
}
["#px","#pg","#plog","#pnorm"].forEach(s => $(s).onchange = drawAnalysis);

function groups(){
  const X = $("#px").value, G = $("#pg").value || "Sensor", out = new Map();
  for (const r of ROWS){
    const x = num(r[X]), a = num(r.A), b = num(r.B);
    if (!isFinite(x) || !isFinite(a) || !isFinite(b)) continue;
    const g = String(r[G] ?? "").trim() || "(blank)";
    if (!out.has(g)) out.set(g, []);
    out.get(g).push({x, A:a, B:b, R:a/b});
  }
  out.forEach(v => v.sort((p,q) => p.x - q.x));
  return {X, G, list:[...out.entries()]};
}
function drawAnalysis(){
  fillPlotControls();
  const {X, G, list} = groups(), log = $("#plog").value === "1", norm = $("#pnorm").value === "first";
  const fmtv = v => fmt(v, 4);
  const tick = v => Math.abs(v) < 1e-20 ? "0" : (Math.abs(v) < 1e-3 ? v.toExponential(1).replace("e-", "e−") : fmt(v, 3));   // short axis labels
  const series = key => list.map(([g, pts], i) => {
    const base = pts[0]?.[key];
    const val = p => norm ? (p[key] / base - 1) * 100 : p[key];
    return [{name:g, type:"line", color:PAL[i % PAL.length], pts:pts.map(p => [p.x, val(p)])},
            {name:g, type:"scatter", color:PAL[i % PAL.length], r:4, hideLegend:true, pts:pts.map(p => [p.x, val(p), p[key]])}];
  }).flat();
  const yl = k => norm ? `${k}: % change from first ${X}` : k;
  const tip = k => (p, s) => [`${s.name} · ${X} = ${fmt(p[0],4)}`, norm ? `${k} ${fmtv(p[2] ?? NaN)} (${fx(p[1],2)} %)` : `${k} = ${fmtv(p[1])}`];
  for (const [id, k] of [["#chA","A"],["#chB","B"],["#chR","R"]]){
    if (!list.length){ $(id).innerHTML = `<p class="hint">Add rows with ${esc(X || "an x value")}, A and B.</p>`; continue; }
    plot($(id), {x:{label:X}, y:{label:yl(k==="R"?"A/B":k), log: log && !norm, fmt: tick}, series:series(k), tip:tip(k==="R"?"A/B":k)});
  }
  // difference of each group from the first group, matched by x
  if (list.length < 2){ $("#chD").innerHTML = `<p class="hint">Needs at least two ${esc(G)} groups.</p>`; $("#dDesc").textContent = ""; }
  else {
    const [refName, ref] = list[0], refAt = new Map(ref.map(p => [p.x.toFixed(6), p]));
    $("#dDesc").textContent = `(other − ${refName}) / ${refName} × 100, for A (solid) and B (dashed), at the same ${X}.`;
    const ds = []; list.slice(1).forEach(([g, pts], i) => {
      const m = pts.filter(p => refAt.has(p.x.toFixed(6))).map(p => ({x:p.x, dA:(p.A/refAt.get(p.x.toFixed(6)).A - 1)*100, dB:(p.B/refAt.get(p.x.toFixed(6)).B - 1)*100}));
      const col = PAL[(i+1) % PAL.length];
      ds.push({name:`${g} A`, type:"line", color:col, pts:m.map(q => [q.x, q.dA])}, {name:`${g} A`, type:"scatter", color:col, r:4, hideLegend:true, pts:m.map(q => [q.x, q.dA])},
              {name:`${g} B`, type:"line", color:col, dash:"5 4", pts:m.map(q => [q.x, q.dB])}, {name:`${g} B`, type:"scatter", color:col, r:3, hideLegend:true, pts:m.map(q => [q.x, q.dB])});
    });
    ds.unshift({name:"", type:"line", color:"#555", width:1, noHover:true, noExtent:true, hideLegend:true, pts:[[-1e9,0],[1e9,0]]});
    plot($("#chD"), {x:{label:X}, y:{label:`difference from ${refName} (%)`, fmt: v => Math.abs(v) < 1e-9 ? "0" : fmt(v, 2)}, series:ds, tip:(p,s) => [`${s.name} · ${X} = ${fmt(p[0],4)}`, `${fx(p[1],3)} %`]});
  }
  drawCompare(X, list);
  drawEffects();
}
function drawCompare(X, list){
  if (!list.length){ $("#ctbl").innerHTML = ""; $("#cnote").textContent = ""; return; }
  const xs = [...new Set(list.flatMap(([,pts]) => pts.map(p => +p.x.toFixed(6))))].sort((a,b) => a-b);
  const at = (pts, x) => pts.find(p => +p.x.toFixed(6) === x);
  const spread = vals => { const v = vals.filter(isFinite); if (v.length < 2) return NaN; const m = v.reduce((a,b)=>a+b,0)/v.length; return (Math.max(...v) - Math.min(...v)) / m * 100; };
  const rows = xs.map(x => { const A = list.map(([,p]) => at(p,x)?.A ?? NaN), B = list.map(([,p]) => at(p,x)?.B ?? NaN); return {x, A, B, sA:spread(A), sB:spread(B)}; });
  window._cmp = {X, names:list.map(([g]) => g), rows};
  $("#ctbl").innerHTML = `<thead><tr><th class="l">${esc(X)}</th>${list.map(([g]) => `<th>A · ${esc(g)}</th>`).join("")}<th>A spread %</th>${list.map(([g]) => `<th>B · ${esc(g)}</th>`).join("")}<th>B spread %</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td class="l">${fmt(r.x,4)}</td>${r.A.map(v => `<td>${fmt(v,5)}</td>`).join("")}<td>${fx(r.sA,2)}</td>${r.B.map(v => `<td>${fmt(v,5)}</td>`).join("")}<td>${fx(r.sB,2)}</td></tr>`).join("")}</tbody>`;
  const allA = rows.map(r => r.sA).filter(isFinite), allB = rows.map(r => r.sB).filter(isFinite);
  $("#cnote").textContent = allA.length ? `Largest spread between groups: A ${fx(Math.max(...allA),2)} %, B ${fx(Math.max(...allB),2)} %. "—" means that group has no value at this ${X}.` : "";
}
$("#dl").onclick = () => {
  const c = window._cmp; if (!c) return;
  const head = [c.X, ...c.names.map(n => "A_" + n), "A_spread_pct", ...c.names.map(n => "B_" + n), "B_spread_pct"];
  const lines = [head.join(","), ...c.rows.map(r => [r.x, ...r.A, r.sA, ...r.B, r.sB].map(v => isFinite(v) ? v : "").join(","))];
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], {type:"text/csv"})); a.download = "ab_comparison.csv"; a.click();
};

/* ---------- quick-add columns ---------- */
document.querySelectorAll(".qcol").forEach(b => b.onclick = () => {
  const c = b.textContent.trim(); if (!COLS.includes(c)) COLS.push(c); save(); drawAll();
  toast(`Column "${c}" added. Type its value in each row.`);
});

/* ---------- 4 · effect of each column on A and B, compared at the same O₂ % ----------
   For every row: deviation of A (and B) from the mean of the rows with the same O₂ %, in %.
   Pooled within-level regression on the column (also centred per O₂ level):
     slope = Σ xc·dA / Σ xc²   (% change of A per unit of the column)
     r     = Σ xc·dA / √(Σ xc² · Σ dA²)                                                   */
const O2 = "O₂ (%)";
function effectFor(col){
  const levels = new Map();
  for (const r of ROWS){
    const c = num(r[O2]), a = num(r.A), b = num(r.B), x = num(r[col]);
    if (![c, a, b, x].every(isFinite)) continue;
    const k = c.toFixed(6); if (!levels.has(k)) levels.set(k, []);
    levels.get(k).push({c, a, b, x, sensor: r.Sensor});
  }
  const pts = [];
  for (const rows of levels.values()){
    if (rows.length < 2) continue;                       // a level needs at least 2 rows to compare
    const mA = rows.reduce((s,q)=>s+q.a,0)/rows.length, mB = rows.reduce((s,q)=>s+q.b,0)/rows.length, mX = rows.reduce((s,q)=>s+q.x,0)/rows.length;
    rows.forEach(q => pts.push({...q, dA:(q.a/mA-1)*100, dB:(q.b/mB-1)*100, xc:q.x-mX}));
  }
  const sxx = pts.reduce((s,p)=>s+p.xc*p.xc,0);
  const fit = k => { const sxy = pts.reduce((s,p)=>s+p.xc*p[k],0), syy = pts.reduce((s,p)=>s+p[k]*p[k],0);
    return sxx > 0 ? {slope: sxy/sxx, r: syy > 0 ? sxy/Math.sqrt(sxx*syy) : 0} : {slope: NaN, r: NaN}; };
  const xs = pts.map(p=>p.x);
  return {col, pts, n: pts.length, nLevels: new Set(pts.map(p=>p.c)).size, range: xs.length ? Math.max(...xs)-Math.min(...xs) : 0,
          noVar: !(sxx > 0), A: fit("dA"), B: fit("dB")};
}
function strength(r, n){ if (!isFinite(r)) return "—"; const a = Math.abs(r);
  const w = a >= 0.7 ? "strong" : a >= 0.3 ? "moderate" : "weak"; return `${w}${n < 6 ? " (few rows)" : ""}`; }
function drawEffects(){
  const cols = COLS.filter(c => !["Sensor","A","B",O2].includes(c) && ROWS.some(r => isFinite(num(r[c]))));
  if (!cols.length){
    $("#etab").innerHTML = ""; $("#enote").innerHTML = `Add a column such as <b>Altitude (m)</b> (Quick add above) and type its value for each row. Rows need the same O₂ % in at least two files to be compared.`;
    $("#ecol").innerHTML = ""; ["#chEA","#chEB"].forEach(s => $(s).innerHTML = ""); return;
  }
  const res = cols.map(effectFor);
  const cell = (e, k) => e.noVar || !e.n ? `<td class="dim">—</td><td class="dim">—</td><td class="dim">—</td>`
    : `<td>${e[k].slope>=0?"+":""}${fmt(e[k].slope,3)}</td><td>${e[k].slope*e.range>=0?"+":""}${fx(e[k].slope*e.range,2)}</td><td>${fx(e[k].r,2)} · ${strength(e[k].r, e.n)}</td>`;
  $("#etab").innerHTML = `<thead><tr><th class="l">Column</th><th>Rows used</th><th>O₂ levels</th>
      <th>A: % per unit</th><th>A: % over data range</th><th>A: r · strength</th><th>B: % per unit</th><th>B: % over data range</th><th>B: r · strength</th></tr></thead>
    <tbody>${res.map(e => `<tr class="click" data-col="${esc(e.col)}"><td class="l">${esc(e.col)}</td><td>${e.n}</td><td>${e.nLevels}</td>${cell(e,"A")}${cell(e,"B")}</tr>`).join("")}</tbody>`;
  document.querySelectorAll("#etab tr.click").forEach(tr => tr.onclick = () => { $("#ecol").value = tr.dataset.col; drawEffectCharts(res); });
  $("#enote").innerHTML = `“% per unit” = how much A (or B) changes, in %, when the column goes up by 1, compared at the same O₂ %. “% over data range” = that change across the lowest to highest value you entered.
    r is the correlation (−1 to 1); |r| ≥ 0.7 strong, 0.3–0.7 moderate, below 0.3 weak. Click a row to plot it.` +
    (res.some(e => e.noVar) ? ` “—” means the column has the same value in every row of each O₂ level, so its effect cannot be separated.` : "");
  const keep = $("#ecol").value;
  $("#ecol").innerHTML = cols.map(c => `<option${c===keep?" selected":""}>${esc(c)}</option>`).join("");
  $("#ecol").onchange = () => drawEffectCharts(res);
  drawEffectCharts(res);
}
function drawEffectCharts(res){
  const e = res.find(x => x.col === $("#ecol").value) || res[0];
  document.querySelectorAll(".ecn").forEach(s => s.textContent = e.col);
  if (!e.n){ ["#chEA","#chEB"].forEach(s => $(s).innerHTML = `<p class="hint">No O₂ level has two or more rows with a value for ${esc(e.col)}.</p>`); return; }
  const lv = [...new Set(e.pts.map(p => p.c))].sort((a,b)=>a-b);
  const xm = e.pts.reduce((s,p)=>s+p.x,0)/e.n, xmin = Math.min(...e.pts.map(p=>p.x)), xmax = Math.max(...e.pts.map(p=>p.x));
  for (const [id, k, key] of [["#chEA","A","dA"],["#chEB","B","dB"]]){
    const series = lv.map((c,i) => ({name:`${fmt(c,4)} % O₂`, type:"scatter", color:PAL[i % PAL.length], r:4.5,
      pts:e.pts.filter(p => p.c === c).map(p => [p.x, p[key], p.sensor, p[k.toLowerCase()]])}));
    if (!e.noVar) series.push({name:`slope ${fmt(e[k].slope,3)} %/unit`, type:"line", color:"#ededed", dash:"5 4", noHover:true,
      pts:[[xmin, e[k].slope*(xmin-xm)], [xmax, e[k].slope*(xmax-xm)]]});
    series.unshift({name:"", type:"line", color:"#555", width:1, noHover:true, noExtent:true, hideLegend:true, pts:[[-1e12,0],[1e12,0]]});
    plot($(id), {x:{label:e.col}, y:{label:`${k}: deviation from its O₂ level (%)`, fmt: v => Math.abs(v) < 1e-9 ? "0" : fmt(v,2)}, series,
      tip:(p,s) => [`${s.name} · ${p[2] || ""}`, `${e.col} = ${fmt(p[0],5)}`, `${k} = ${fmt(p[3],5)} (${p[1]>=0?"+":""}${fx(p[1],3)} %)`]});
  }
}

load(); drawAll();
