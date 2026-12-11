"use strict";
/* Table + chart builder for the per-row result. Opened in a new tab from panel 5 (?model=…&method=…). */
const QS = new URLSearchParams(location.search), MODEL = QS.get("model") || "AB", METHOD = QS.get("method") || "minchange";
const PAL = ["#3987e5","#d95926","#199e70","#c98500","#d55181","#9085e9","#e66767","#6da7ec","#ededed","#8a8a8a"];
let COLS = [], ROWS = [], ADDED = [], NUMERIC = [], CH = [], KEY = "";
const T = {page:0, per:100, sort:null, dir:1, q:"", only:false};
const tick = v => Math.abs(v) < 1e-20 ? "0" : (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6 ? v.toExponential(1).replace("e-", "e−") : fmt(v, 3));
const ci = name => COLS.indexOf(name);
const firstAdded = () => COLS.length - ADDED.length;

/* ---------- load ---------- */
(async () => {
  try {
    const [t, st] = await Promise.all([
      api("/api/rowab/table", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({model:MODEL, method:METHOD})}),
      api("/api/state")]);
    COLS = t.columns; ROWS = t.rows; ADDED = t.added;
    NUMERIC = COLS.map((_, j) => { const v = ROWS.map(r => r[j]).filter(x => x !== null); return v.length > 0 && v.filter(x => typeof x === "number").length >= v.length * 0.8; });
    const fname = st.result?.filename || "your file";
    const mlabel = METHOD === "all" ? "all conditions" : (st.result?.models.find(m => m.key === MODEL)?.label || MODEL) + (["A_only","B_only","K"].includes(MODEL) ? "" : ` · ${METHOD === "scale" ? "scale both" : "smallest change"}`);
    document.title = `Zirconia O₂ · ${fname} · table and charts`;
    $("#ttl").textContent = `${fname} — table and charts`;
    $("#info").textContent = `${ROWS.length} rows · ${COLS.length - 1 - ADDED.length} columns from your file + ${ADDED.length} per-row columns (${ADDED.map(a => a.name).join(", ")}) · per-row values from: ${mlabel}`;
    KEY = "o2charts:" + METHOD + ":" + COLS.join("|");
    try { CH = JSON.parse(localStorage.getItem(KEY)) || []; } catch { CH = []; }
    if (!CH.length){ CH.push(preset("A")); if (ADDED.length > 1) CH.push(preset("B")); }
    $("#layout").value = localStorage.getItem("o2charts:layout") || "2";
    drawGrid(); drawTable();
  } catch(e){ $("#info").innerHTML = `<span class="err">${esc(e.message)}</span> — go back to the fit page, run the optimizations and open this again.`; }
})();

/* ---------- table ---------- */
let tq; $("#q").oninput = e => { clearTimeout(tq); tq = setTimeout(() => { T.q = e.target.value.trim().toLowerCase(); T.page = 0; drawTable(); }, 200); };
$("#only").onchange = e => { T.only = e.target.checked; T.page = 0; drawTable(); };
$("#per").onchange = e => { T.per = +e.target.value; T.page = 0; drawTable(); };
$("#prev").onclick = () => { T.page = Math.max(0, T.page - 1); drawTable(); };
$("#next").onclick = () => { T.page++; drawTable(); };
function sorted(rows, k, d){ return rows.slice().sort((a,b) => { const x = a[k], y = b[k]; if (x === null) return 1; if (y === null) return -1;
  return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, {numeric:true})) * d; }); }
function drawTable(){
  const fa = firstAdded(); let rows = ROWS;
  if (T.only) rows = rows.filter(r => r[fa] !== null);
  if (T.q) rows = rows.filter(r => r.some(v => v !== null && String(typeof v === "number" ? +v.toPrecision(8) : v).toLowerCase().includes(T.q)));
  if (T.sort !== null) rows = sorted(rows, T.sort, T.dir);
  const pages = Math.max(1, Math.ceil(rows.length / T.per)); T.page = Math.min(T.page, pages - 1);
  const hl = "background:#0d1626";
  $("#t").innerHTML = `<thead><tr>${COLS.map((c,i) => `<th class="${i===0?"l":""}" data-k="${i}" style="cursor:pointer;${i>=fa?hl+";color:#9ec5f4":""}">${esc(c)}${T.sort===i?(T.dir>0?" ↑":" ↓"):""}</th>`).join("")}</tr></thead>
    <tbody>${rows.slice(T.page*T.per, (T.page+1)*T.per).map(r => `<tr>${r.map((v,i) => `<td class="${i===0?"l":""}" style="${i>=fa?hl+";color:#fff":""}">${v === null ? "" : typeof v === "number" ? fmt(v,6) : esc(v)}</td>`).join("")}</tr>`).join("")
      || `<tr><td class="l" colspan="${COLS.length}" style="color:var(--muted)">No rows match.</td></tr>`}</tbody>`;
  document.querySelectorAll("#t th").forEach(th => th.onclick = () => { const k = +th.dataset.k; T.dir = T.sort === k ? -T.dir : 1; T.sort = k; drawTable(); });
  $("#tinfo").textContent = `${rows.length} of ${ROWS.length} rows shown`;
  $("#page").textContent = `Page ${T.page + 1} of ${pages}`; $("#prev").disabled = T.page === 0; $("#next").disabled = T.page >= pages - 1;
}

/* ---------- chart configs ---------- */
let nid = Date.now();
function findCol(re, fallbackNumeric = true){ const i = COLS.findIndex((c,j) => j > 0 && j < firstAdded() && re.test(c)); if (i > 0) return COLS[i];
  return fallbackNumeric ? COLS.find((c,j) => j > 0 && NUMERIC[j]) : ""; }
// the O₂ concentration column for quick-add charts: a name with "conc", else O2/O₂ together with "%"
const o2col = (fallbackNumeric) => findCol(/conc/i, false) || findCol(/(o2|o₂).*%|%.*(o2|o₂)/i, false) || (fallbackNumeric ? findCol(/$^/) : "");
function preset(kind){
  const base = {id: nid++, type:"scatter", group:"", agg:"none", xmin:"", xmax:"", ymin:"", ymax:"", logx:false, logy:false, only:true, full:false, size:3};
  if (kind === "A") return {...base, title:`${ADDED[0].name} vs pressure`, x: findCol(/press/i), ys:[ADDED[0].name], group: o2col(false)};
  if (kind === "B") return {...base, title:`${ADDED[1].name} vs pressure`, x: findCol(/press/i), ys:[ADDED[1].name], group: o2col(false)};
  return {...base, title:"Per-row values vs O₂ % (mean of rows)", type:"line", agg:"mean", x: o2col(true), ys: ADDED.map(a => a.name)};
}
const save = () => localStorage.setItem(KEY, JSON.stringify(CH));
$("#add").onclick = () => { CH.push({...preset("A"), title:"New chart", group:""}); save(); drawGrid(); };
document.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { if (b.dataset.q === "B" && ADDED.length < 2) return; CH.push(preset(b.dataset.q)); save(); drawGrid(); });
$("#clearCharts").onclick = () => { if (confirm("Remove all charts?")) { CH = []; save(); drawGrid(); } };
$("#layout").onchange = () => { localStorage.setItem("o2charts:layout", $("#layout").value); drawGrid(); };

function opt(list, sel, empty){ return (empty !== undefined ? `<option value="">${empty}</option>` : "") + list.map(c => `<option${c===sel?" selected":""}>${esc(c)}</option>`).join(""); }
function drawGrid(){
  const g = $("#grid"); g.style.gridTemplateColumns = `repeat(${$("#layout").value}, minmax(0,1fr))`;
  if (!CH.length){ g.innerHTML = `<p class="hint">No charts. Click “+ Add chart” or a quick-add button.</p>`; return; }
  const all = COLS.slice(1), nums = COLS.filter((c,j) => j > 0 && NUMERIC[j]);
  g.innerHTML = CH.map(c => `<div class="cc${c.full ? " full" : ""}" data-id="${c.id}">
    <div class="cc-h"><input class="title" data-o="title" value="${esc(c.title)}">
      <button class="ibtn" data-a="full" title="Full width / normal">${c.full ? "⇤ Normal" : "⇔ Full width"}</button>
      <button class="ibtn" data-a="dup" title="Duplicate">⧉ Copy</button><button class="ibtn" data-a="up" title="Move up">↑</button><button class="ibtn" data-a="del" title="Remove">✕</button></div>
    <div class="opts">
      <div class="field"><label class="f">Type</label><div class="inp"><select data-o="type">${["scatter","line","bar"].map(t => `<option value="${t}"${t===c.type?" selected":""}>${t[0].toUpperCase()+t.slice(1)}</option>`).join("")}</select></div></div>
      <div class="field"><label class="f">x-axis</label><div class="inp"><select data-o="x">${opt(all, c.x)}</select></div></div>
      <div class="field"><label class="f">Colour / group by</label><div class="inp"><select data-o="group">${opt(all, c.group, "None")}</select></div></div>
      <div class="field"><label class="f">Combine rows with the same x</label><div class="inp"><select data-o="agg">${[["none","No (every row)"],["mean","Mean"],["median","Median"],["sum","Sum"],["min","Min"],["max","Max"],["count","Count"]].map(([v,t]) => `<option value="${v}"${v===c.agg?" selected":""}>${t}</option>`).join("")}</select></div></div>
    </div>
    <div class="field" style="margin-bottom:6px"><label class="f">y-axis (tick one or more)</label><div class="ys">${nums.map(n => `<label><input type="checkbox" data-y="${esc(n)}"${c.ys.includes(n)?" checked":""}>${esc(n)}</label>`).join("")}</div></div>
    <details class="more"><summary>Ranges and options</summary><div class="opts">
      <div class="field"><label class="f">x min</label><div class="inp"><input data-o="xmin" type="number" step="any" value="${c.xmin}" placeholder="auto"></div></div>
      <div class="field"><label class="f">x max</label><div class="inp"><input data-o="xmax" type="number" step="any" value="${c.xmax}" placeholder="auto"></div></div>
      <div class="field"><label class="f">y min</label><div class="inp"><input data-o="ymin" type="number" step="any" value="${c.ymin}" placeholder="auto"></div></div>
      <div class="field"><label class="f">y max</label><div class="inp"><input data-o="ymax" type="number" step="any" value="${c.ymax}" placeholder="auto"></div></div>
      <div class="field"><label class="f">x scale</label><div class="inp"><select data-o="logx"><option value="">Linear</option><option value="1"${c.logx?" selected":""}>Log</option></select></div></div>
      <div class="field"><label class="f">y scale</label><div class="inp"><select data-o="logy"><option value="">Linear</option><option value="1"${c.logy?" selected":""}>Log</option></select></div></div>
      <div class="field"><label class="f">Rows</label><div class="inp"><select data-o="only"><option value="1"${c.only?" selected":""}>Only rows with per-row values</option><option value=""${c.only?"":" selected"}>All rows</option></select></div></div>
      <div class="field"><label class="f">Point / line size</label><div class="inp"><input data-o="size" type="number" min="1" max="10" step="0.5" value="${c.size}"></div></div>
    </div></details>
    <div class="ch" style="min-height:300px"></div><p class="hint cmsg" style="margin:6px 0 0"></p></div>`).join("");
  g.querySelectorAll(".cc").forEach(card => {
    const c = CH.find(x => x.id === +card.dataset.id), redraw = () => { save(); drawChart(c, card); };
    card.querySelectorAll("[data-o]").forEach(el => el.addEventListener(el.tagName === "INPUT" && el.type !== "checkbox" ? "input" : "change", () => {
      const k = el.dataset.o; c[k] = ["logx","logy","only"].includes(k) ? el.value === "1" : k === "size" ? (+el.value || 3) : el.value; if (k !== "title") redraw(); else save(); }));
    card.querySelectorAll("[data-y]").forEach(el => el.onchange = () => { c.ys = [...card.querySelectorAll("[data-y]:checked")].map(x => x.dataset.y); redraw(); });
    card.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { const i = CH.indexOf(c);
      if (b.dataset.a === "del") CH.splice(i, 1); else if (b.dataset.a === "dup") CH.splice(i + 1, 0, {...c, id: nid++, ys:[...c.ys], title: c.title + " (copy)"});
      else if (b.dataset.a === "up" && i > 0) [CH[i-1], CH[i]] = [CH[i], CH[i-1]]; else if (b.dataset.a === "full") c.full = !c.full;
      save(); drawGrid(); });
    drawChart(c, card);
  });
}

/* ---------- drawing ---------- */
const AGG = {mean: v => v.reduce((a,b)=>a+b,0)/v.length, sum: v => v.reduce((a,b)=>a+b,0), min: v => Math.min(...v), max: v => Math.max(...v), count: v => v.length,
  median: v => { const s = v.slice().sort((a,b)=>a-b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2; }};
const keyOf = v => typeof v === "number" ? +v.toPrecision(10) : String(v);
function drawChart(c, card){
  const el = card.querySelector(".ch"), msg = card.querySelector(".cmsg"); msg.textContent = "";
  const xi = ci(c.x), gi = c.group ? ci(c.group) : -1, yis = c.ys.map(ci).filter(i => i > 0), fa = firstAdded();
  if (xi < 0 || !yis.length){ el.innerHTML = `<p class="hint">Choose an x column and tick at least one y column.</p>`; return; }
  let rows = ROWS.filter(r => r[xi] !== null && (!c.only || r[fa] !== null));
  const xNum = NUMERIC[xi] && c.type !== "bar";
  const xcats = xNum ? null : [...new Set(rows.map(r => keyOf(r[xi])))].sort((a,b) => typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, {numeric:true}));
  const groups = gi >= 0 ? [...new Set(rows.map(r => r[gi] === null ? "(blank)" : keyOf(r[gi])))].sort((a,b) => typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, {numeric:true})) : [null];
  if (groups.length > 20){ msg.textContent = `“${c.group}” has ${groups.length} different values; showing the first 20. Pick a column with fewer values to colour by.`; groups.length = 20; }
  // build series: one per (y, group)
  const series = [];
  yis.forEach((yi, a) => groups.forEach((g, b) => {
    const rs = rows.filter(r => r[yi] !== null && typeof r[yi] === "number" && (g === null || (r[gi] === null ? "(blank)" : keyOf(r[gi])) === g));
    let pts;
    if (c.agg !== "none" || c.type === "bar"){
      const m = new Map(); rs.forEach(r => { const k = keyOf(r[xi]); if (!m.has(k)) m.set(k, []); m.get(k).push(r[yi]); });
      const f = AGG[c.agg] || AGG.mean;
      pts = [...m.entries()].map(([k, v]) => [k, f(v), v.length]);
    } else pts = rs.map(r => [keyOf(r[xi]), r[yi], 1, r[0]]);
    const name = (yis.length > 1 ? COLS[yi] : "") + (g !== null ? `${yis.length > 1 ? " · " : ""}${c.group} = ${g}` : "") || COLS[yi];
    series.push({name, color: PAL[(yis.length > 1 && groups.length > 1 ? a * groups.length + b : (groups.length > 1 ? b : a)) % PAL.length], pts});
  }));
  const ylab = c.ys.length === 1 ? c.ys[0] : c.ys.join(", ");
  if (c.type === "bar"){
    const cats = xcats.slice(0, 60); if (xcats.length > 60) msg.textContent = `${xcats.length} different x values; showing the first 60. Use “Combine rows” with a column that has fewer values, or a line chart.`;
    bars(el, {xlabel:c.x, ylabel:(c.agg === "none" ? "mean of " : c.agg + " of ") + ylab, series: series.map(s => ({name:s.name, color:s.color})),
      groups: cats.map(k => ({label: typeof k === "number" ? fmt(k, 4) : String(k), values: series.map(s => { const p = s.pts.find(q => q[0] === k); return p ? p[1] : 0; })}))});
    return;
  }
  const xv = k => xNum ? k : xcats.indexOf(k);
  const num = v => v === "" || v === null || v === undefined ? undefined : +v;
  const out = series.map(s => {
    let pts = s.pts.map(p => [xv(p[0]), p[1], p[0], p[2], p[3]]).filter(p => (!c.logx || p[0] > 0) && (!c.logy || p[1] > 0));
    if (c.type === "line") pts.sort((p, q) => p[0] - q[0]);
    return c.type === "line"
      ? [{name:s.name, type:"line", color:s.color, width:c.size * 0.7, pts}, {name:s.name, type:"scatter", color:s.color, r:c.size * 0.9, hideLegend:true, pts}]
      : [{name:s.name, type:"scatter", color:s.color, r:c.size, pts}];
  }).flat();
  if (!out.some(s => s.pts.length)){ el.innerHTML = `<p class="hint">No numbers to plot with these choices${c.logx || c.logy ? " (log scale drops values ≤ 0)" : ""}.</p>`; return; }
  plot(el, {height:300, legend: series.length > 1,
    x:{label:c.x, log:c.logx && xNum, min:num(c.xmin), max:num(c.xmax), fmt: xNum ? tick : v => { const k = xcats[Math.round(v)]; return k === undefined ? "" : String(typeof k === "number" ? fmt(k,4) : k).slice(0,12); }},
    y:{label:ylab, log:c.logy, min:num(c.ymin), max:num(c.ymax), fmt:tick}, series:out,
    tip:(p, s) => [`${s.name}`, `${c.x} = ${typeof p[2] === "number" ? fmt(p[2],6) : p[2]}`, `${s.name.split(" · ")[0] && c.ys.length > 1 ? s.name.split(" · ")[0] : ylab} = ${fmt(p[1],6)}`,
      c.agg !== "none" ? `${c.agg} of ${p[3]} rows` : (p[4] ? `Excel row ${p[4]}` : "")]});
}
