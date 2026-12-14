"use strict";
/* 5 · One A, B per row. Appears when results exist (watches the Results panel), so fit.js is unchanged. */
const RA_HOW = {
  minchange: "One row gives one equation (predicted O₂ = known O₂) but there are two unknowns, so the global A, B fill the gap: each row gets the A, B closest to the global values (smallest % change) that reproduce its O₂ exactly. Low-pressure rows, where Knudsen diffusion dominates, mostly change A; high-pressure rows mostly change B.",
  scale: "Each row keeps the global ratio A/B and both are multiplied by one factor, chosen so the row's predicted O₂ equals its known O₂ exactly. Simple, but A and B always move together.",
  all: "Every condition, each row reproducing its known O₂ exactly. 1 (B = 1): A_row = (X − q)/p. 2 (A = 1): B_row = (X − p)/q. 4 (A = B = K): K_row = X/(p + q). These have one unknown, so one row fixes it. 3 (A and B) and the average have two unknowns, so each row gets the smallest change from that condition's global A, B. X = −ln(1 − C/100); p and q are the row's Knudsen and bulk terms. (The “Global A, B” choice is not used here.)",
};
const raShort = {theory:"Theory (A = B = 1)", A_only:"1 · Optimize A", B_only:"2 · Optimize B", AB:"3 · Optimize A and B", K:"4 · Optimize K", avg:"Average of 1–4", note:"5 · Notebook fit"};
let RA = null;
const FIXED_HOW = {
  A_only: "Condition 1 keeps B = 1 for every row, so only A is found per row: A_row = (X − q)/p, which reproduces each row's O₂ exactly. B_row stays 1. (The method choice does not apply: one unknown, one exact answer.)",
  B_only: "Condition 2 keeps A = 1 for every row, so only B is found per row: B_row = (X − p)/q, which reproduces each row's O₂ exactly. A_row stays 1. (The method choice does not apply.)",
  K: "Condition 4 keeps A = B = K for every row: K_row = X/(p + q), so A_row = B_row = K_row and each row's O₂ is reproduced exactly. (The method choice does not apply.)",
};
function raHowText(){ const m = $("#raMethod").value, k = $("#raModel").value; return m === "all" ? RA_HOW.all : (FIXED_HOW[k] || RA_HOW[m]); }

function raSetup(){
  if (typeof RES === "undefined" || !RES) return;
  $("#rowab").classList.remove("hidden");
  const keep = $("#raModel").value || "AB";
  $("#raModel").innerHTML = RES.models.map(m => `<option value="${m.key}"${m.key===keep?" selected":""}>${esc(raShort[m.key] || m.label)} — A ${fmt(m.A,4)}, B ${fmt(m.B,4)}</option>`).join("");
  $("#raHow").textContent = raHowText();
  $("#raModel").disabled = $("#raMethod").value === "all";
  $("#raOut").innerHTML = ""; RA = null;
}
new MutationObserver(() => { if (!$("#results").classList.contains("hidden")) raSetup(); else $("#rowab").classList.add("hidden"); })
  .observe($("#results"), {attributes:true, attributeFilter:["class"]});
$("#raMethod").onchange = () => { $("#raHow").textContent = raHowText(); $("#raModel").disabled = $("#raMethod").value === "all"; if (RA) raRun(); };
$("#raModel").onchange = () => { $("#raHow").textContent = raHowText(); if (RA) raRun(); };
$("#raGo").onclick = raRun;

async function raRun(){
  const model = $("#raModel").value, method = $("#raMethod").value;
  $("#raGo").disabled = true;
  try { RA = await api("/api/rowab", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({model, method})}); raShow(model, method); }
  catch(e){ $("#raOut").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  $("#raGo").disabled = false;
}
function raShow(model, method){
  if (method === "all") return raShowAll();
  const r = RA, q = `model=${encodeURIComponent(model)}&method=${method}`, sA = r.A_stats, sB = r.B_stats;
  const pct = (v, g) => `${(v/g-1)*100 >= 0 ? "+" : ""}${fx((v/g-1)*100,1)} %`;
  $("#raOut").innerHTML = `
    <div class="tiles" style="margin-top:6px">
      <div class="tile"><div class="t">Rows with A_row, B_row</div><div class="v">${r.n}</div><div class="s">of ${r.n_total} · others are blank (filtered or not usable)</div></div>
      ${r.fixed === "A" ? `<div class="tile"><div class="t">A_row</div><div class="v">1</div><div class="s">fixed at 1 for every row (condition 2)</div></div>`
        : `<div class="tile"><div class="t">A_row${r.fixed === "AeqB" ? " = B_row = K_row" : ""} · global ${fmt(r.A,4)}</div><div class="v" style="font-size:18px;margin-top:10px">${fmt(sA.min,4)} – ${fmt(sA.max,4)}</div><div class="s">mean ${fmt(sA.mean,4)} · ${pct(sA.min,r.A)} to ${pct(sA.max,r.A)}</div></div>`}
      ${r.fixed === "B" ? `<div class="tile"><div class="t">B_row</div><div class="v">1</div><div class="s">fixed at 1 for every row (condition 1)</div></div>`
        : r.fixed === "AeqB" ? `<div class="tile"><div class="t">B_row</div><div class="v" style="font-size:18px;margin-top:10px">= A_row</div><div class="s">condition 4: A = B = K in every row</div></div>`
        : `<div class="tile"><div class="t">B_row · global ${fmt(r.B,4)}</div><div class="v" style="font-size:18px;margin-top:10px">${fmt(sB.min,4)} – ${fmt(sB.max,4)}</div><div class="s">mean ${fmt(sB.mean,4)} · ${pct(sB.min,r.B)} to ${pct(sB.max,r.B)}</div></div>`}
      <div class="tile"><div class="t">Check: predicted − known O₂</div><div class="v">${r.max_check_error < 1e-6 ? "0" : fmt(r.max_check_error,3)} %</div><div class="s">largest over all rows${r.fallback ? ` · ${r.fallback} rows used “scale”` : ""}${r.nonpos ? ` · <span class="bad">${r.nonpos} rows ≤ 0</span>` : ""}</div></div>
    </div>
    <div class="row" style="margin-bottom:16px">
      <a class="btn primary" href="/api/rowab/download?${q}&fmt=xlsx">Download Excel · all columns + A_row, B_row</a>
      <a class="btn" href="/api/rowab/download?${q}&fmt=csv">Download CSV</a>
      <a class="btn" href="/static/table.html?${q}" target="_blank" rel="noopener">Open table &amp; charts in new tab ↗</a>
      <span class="note">Every row and column of ${esc(RES.filename)}, with A_row and B_row added at the end.</span></div>
    <div class="grid g2">
      <div class="card"><div class="card-h"><h3>A_row vs pressure</h3></div><p class="desc">Each point is one row. Dashed line = global A.</p><div id="raA" style="min-height:260px"></div></div>
      <div class="card"><div class="card-h"><h3>B_row vs pressure</h3></div><p class="desc">Each point is one row. Dashed line = global B.</p><div id="raB" style="min-height:260px"></div></div>
    </div>
    <div id="raFull" style="margin-top:20px"></div>`;
  RT.pct = true; raTable(model, method);
  const tick = v => Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : fmt(v,3);
  for (const [id, k, g] of [["#raA","A_row",r.A],["#raB","B_row",r.B]]){
    const xs = r.P_kPa;
    plot($(id), {x:{label:"pressure (kPa)"}, y:{label:k, fmt:tick}, legend:false,
      series:[{name:"global", type:"line", color:"#888", dash:"5 4", noHover:true, pts:[[Math.min(...xs), g],[Math.max(...xs), g]]},
              {name:k, type:"scatter", color:k==="A_row" ? "#3987e5" : "#199e70", r:3, pts:xs.map((x,i) => [x, r[k][i], r.row[i], r.C[i]])}],
      tip:p => [`row ${p[2]} · known ${fmt(p[3],4)} %`, `P ${fmt(p[0],5)} kPa`, `${k} = ${fmt(p[1],5)}`]});
  }
}

/* ---------- full table: every column of the file + A_row, B_row (same as the Excel download) ---------- */
const RT = {cols:[], rows:[], added:[], page:0, per:100, sort:null, dir:1, q:"", only:false, pct:true};
async function raTable(model, method){
  $("#raFull").innerHTML = `<p class="note">Loading table…</p>`;
  try {
    const t = await api("/api/rowab/table", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({model, method})});
    Object.assign(RT, {cols:t.columns, rows:t.rows, added:t.added, page:0, sort:null, dir:1});
    const names = t.added.map(a => a.name).join(", ");
    $("#raFull").innerHTML = `
      <div class="card-h" style="margin-bottom:10px"><a class="btn" style="order:2" href="/static/table.html?model=${encodeURIComponent(model)}&method=${method}" target="_blank" rel="noopener">Open in new tab with charts ↗</a><h3>Full table · ${t.rows.length} rows · your ${t.columns.length - 1 - t.added.length} columns + ${t.added.length} per-row columns</h3></div>
      <p class="hint">Every row and column of your file, with ${esc(names)} at the end, exactly as in the download. Click a column title to sort.
        Blank per-row values = row removed by the filter or not usable.</p>
      <div class="row" style="margin-bottom:10px">
        <div class="inp" style="width:260px;height:34px"><input id="rtQ" placeholder="Search any value…"></div>
        <label class="btn chip"><input type="checkbox" id="rtOnly"> Only rows with per-row values</label>
        <label class="btn chip"><input type="checkbox" id="rtPct" checked> Show % vs global</label>
        <div class="inp" style="width:130px;height:34px"><select id="rtPer"><option>50</option><option selected>100</option><option>250</option><option value="100000">All</option></select></div>
        <span class="note" id="rtInfo"></span></div>
      <div class="tbl" style="max-height:620px"><table id="rtT"></table></div>
      <div class="row" style="margin-top:10px"><button class="btn" id="rtPrev" type="button">← Previous</button><span class="note" id="rtPage"></span><button class="btn" id="rtNext" type="button">Next →</button></div>`;
    let tm; $("#rtQ").oninput = e => { clearTimeout(tm); tm = setTimeout(() => { RT.q = e.target.value.trim().toLowerCase(); RT.page = 0; rtDraw(); }, 200); };
    $("#rtOnly").onchange = e => { RT.only = e.target.checked; RT.page = 0; rtDraw(); };
    $("#rtPct").onchange = e => { RT.pct = e.target.checked; rtDraw(); };
    $("#rtPer").onchange = e => { RT.per = +e.target.value; RT.page = 0; rtDraw(); };
    $("#rtPrev").onclick = () => { RT.page = Math.max(0, RT.page - 1); rtDraw(); };
    $("#rtNext").onclick = () => { RT.page++; rtDraw(); };
    $("#rtOnly").checked = RT.only; $("#rtPct").checked = RT.pct;
    rtDraw();
  } catch(e){ $("#raFull").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function rtDraw(){
  const n = RT.cols.length, k = RT.added.length, iA = n - k, G = RT.added.map(a => a.global);
  let rows = RT.rows;
  if (RT.only) rows = rows.filter(r => r[iA] !== null);
  if (RT.q) rows = rows.filter(r => r.some(v => v !== null && String(typeof v === "number" ? +v.toPrecision(8) : v).toLowerCase().includes(RT.q)));
  if (RT.sort !== null){
    const k = RT.sort, d = RT.dir;
    rows = rows.slice().sort((a,b) => { const x = a[k], y = b[k]; if (x === null) return 1; if (y === null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, {numeric:true})) * d; });
  }
  const pages = Math.max(1, Math.ceil(rows.length / RT.per)); RT.page = Math.min(RT.page, pages - 1);
  const view = rows.slice(RT.page * RT.per, (RT.page + 1) * RT.per);
  const cell = v => v === null ? "" : typeof v === "number" ? fmt(v, 6) : esc(v);
  const pc = (v, g) => v === null ? "" : `${(v/g-1)*100 >= 0 ? "+" : ""}${fx((v/g-1)*100,1)} %`;
  const hl = "background:#0d1626";
  $("#rtT").innerHTML = `<thead><tr>${RT.cols.map((c,i) => `<th class="${i===0?"l":""}" data-k="${i}" style="cursor:pointer;${i>=iA?hl+";color:#9ec5f4":""}">${esc(c)}${RT.sort===i?(RT.dir>0?" ↑":" ↓"):""}</th>`).join("")}${
      RT.pct ? RT.added.map(a => `<th style="${hl};color:#9ec5f4">${esc(a.name)} vs global</th>`).join("") : ""}</tr></thead>
    <tbody>${view.map(r => `<tr>${r.map((v,i) => `<td class="${i===0?"l":""}" style="${i>=iA?hl+";color:#fff":""}">${cell(v)}</td>`).join("")}${
      RT.pct ? G.map((g,j) => `<td style="${hl}">${pc(r[iA + j], g)}</td>`).join("") : ""}</tr>`).join("") ||
      `<tr><td class="l" colspan="${n + k}" style="color:var(--muted)">No rows match.</td></tr>`}</tbody>`;
  document.querySelectorAll("#rtT th[data-k]").forEach(th => th.onclick = () => {
    const k = +th.dataset.k; RT.dir = RT.sort === k ? -RT.dir : 1; RT.sort = k; rtDraw(); });
  const withAB = RT.rows.filter(r => r[iA] !== null).length;
  $("#rtInfo").textContent = `${rows.length} of ${RT.rows.length} rows shown · ${withAB} have per-row values`;
  $("#rtPage").textContent = `Page ${RT.page + 1} of ${pages}`;
  $("#rtPrev").disabled = RT.page === 0; $("#rtNext").disabled = RT.page >= pages - 1;
}

/* ---------- all conditions at once ---------- */
const COND_COL = {A_only:"#3987e5", B_only:"#199e70", AB:"#d95926", K:"#c98500", avg:"#ededed"};
function raShowAll(){
  const r = RA, cols = r.columns, q = `method=all`;
  const pct = (v, g) => `${(v/g-1)*100 >= 0 ? "+" : ""}${fx((v/g-1)*100,1)} %`;
  const bad = cols.filter(c => c.nonpos > 0);
  $("#raOut").innerHTML = `
    <div class="tbl" style="margin-top:6px"><table><thead><tr><th class="l">Per-row column</th><th>Global (whole dataset)</th><th>Lowest row</th><th>Highest row</th>
      <th>Mean</th><th>Spread (std)</th><th>Rows ≤ 0</th><th>Check: max |pred − known|</th></tr></thead><tbody>${cols.map(c => `<tr>
        <td class="l"><span class="sw" style="background:${COND_COL[c.cond]}"></span>${esc(c.name)}</td><td>${fmt(c.global,5)}</td>
        <td>${fmt(c.stats.min,5)} <span class="dim">(${pct(c.stats.min,c.global)})</span></td><td>${fmt(c.stats.max,5)} <span class="dim">(${pct(c.stats.max,c.global)})</span></td>
        <td>${fmt(c.stats.mean,5)}</td><td>${fmt(c.stats.std,4)}</td><td class="${c.nonpos ? "bad" : ""}">${c.nonpos}</td>
        <td>${c.check < 1e-6 ? "0" : fmt(c.check,3)} %</td></tr>`).join("")}</tbody></table></div>
    <p class="hint" style="margin-top:10px">${r.n} of ${r.n_total} rows have values (others are filtered out or not usable). Every column reproduces each row's known O₂ exactly.
      ${bad.length ? `<b style="color:var(--bad)">${bad.map(c => esc(c.name)).join(", ")}: ${bad.map(c => c.nonpos).join(", ")} rows ≤ 0.</b>
        With only one factor free, rows where that factor's term is small (for A: high pressure, where Knudsen diffusion is a small share) need a huge or negative value
        to absorb the whole difference, so that condition is unstable per row. Prefer the columns with a narrow range.` : ""}</p>
    <div class="row" style="margin:12px 0 16px">
      <a class="btn primary" href="/api/rowab/download?${q}&fmt=xlsx">Download Excel · all columns + ${cols.length} per-row columns</a>
      <a class="btn" href="/api/rowab/download?${q}&fmt=csv">Download CSV</a>
      <a class="btn" href="/static/table.html?${q}" target="_blank" rel="noopener">Open table &amp; charts in new tab ↗</a></div>
    <div class="card"><div class="card-h"><h3>Per-row values vs pressure</h3>
        <div class="inp mini" style="width:220px"><select id="raPick">${cols.map((c,i) => `<option value="${i}">${esc(c.name)}</option>`).join("")}</select></div></div>
      <p class="desc">Each point is one row. Dashed line = that condition's global value.</p><div id="raAll" style="min-height:280px"></div></div>
    <div id="raFull" style="margin-top:20px"></div>`;
  const draw = () => {
    const c = cols[+$("#raPick").value], xs = r.P_kPa;
    plot($("#raAll"), {x:{label:"pressure (kPa)"}, y:{label:c.name}, legend:false,
      series:[{name:"", type:"line", color:"#555", width:1, noHover:true, noExtent:true, pts:[[-1e9,0],[1e9,0]]},
              {name:"global", type:"line", color:"#888", dash:"5 4", noHover:true, pts:[[Math.min(...xs), c.global],[Math.max(...xs), c.global]]},
              {name:c.name, type:"scatter", color:COND_COL[c.cond], r:3, pts:xs.map((x,i) => [x, c.values[i], r.row[i], r.C[i]])}],
      tip:p => [`row ${p[2]} · known ${fmt(p[3],4)} %`, `P ${fmt(p[0],5)} kPa`, `${c.name} = ${fmt(p[1],5)}`]});
  };
  $("#raPick").onchange = draw; draw();
  RT.pct = false; raTable("", "all");
}
