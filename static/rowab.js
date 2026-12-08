"use strict";
/* 5 · One A, B per row. Appears when results exist (watches the Results panel), so fit.js is unchanged. */
const RA_HOW = {
  minchange: "One row gives one equation (predicted O₂ = known O₂) but there are two unknowns, so the global A, B fill the gap: each row gets the A, B closest to the global values (smallest % change) that reproduce its O₂ exactly. Low-pressure rows, where Knudsen diffusion dominates, mostly change A; high-pressure rows mostly change B.",
  scale: "Each row keeps the global ratio A/B and both are multiplied by one factor, chosen so the row's predicted O₂ equals its known O₂ exactly. Simple, but A and B always move together.",
};
const raShort = {theory:"Theory (A = B = 1)", A_only:"1 · Optimize A", B_only:"2 · Optimize B", AB:"3 · Optimize A and B", K:"4 · Optimize K", avg:"Average of 1–4"};
let RA = null;

function raSetup(){
  if (typeof RES === "undefined" || !RES) return;
  $("#rowab").classList.remove("hidden");
  const keep = $("#raModel").value || "AB";
  $("#raModel").innerHTML = RES.models.map(m => `<option value="${m.key}"${m.key===keep?" selected":""}>${esc(raShort[m.key] || m.label)} — A ${fmt(m.A,4)}, B ${fmt(m.B,4)}</option>`).join("");
  $("#raHow").textContent = RA_HOW[$("#raMethod").value];
  $("#raOut").innerHTML = ""; RA = null;
}
new MutationObserver(() => { if (!$("#results").classList.contains("hidden")) raSetup(); else $("#rowab").classList.add("hidden"); })
  .observe($("#results"), {attributes:true, attributeFilter:["class"]});
$("#raMethod").onchange = () => { $("#raHow").textContent = RA_HOW[$("#raMethod").value]; if (RA) raRun(); };
$("#raModel").onchange = () => { if (RA) raRun(); };
$("#raGo").onclick = raRun;

async function raRun(){
  const model = $("#raModel").value, method = $("#raMethod").value;
  $("#raGo").disabled = true;
  try { RA = await api("/api/rowab", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({model, method})}); raShow(model, method); }
  catch(e){ $("#raOut").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  $("#raGo").disabled = false;
}
function raShow(model, method){
  const r = RA, q = `model=${encodeURIComponent(model)}&method=${method}`, sA = r.A_stats, sB = r.B_stats;
  const pct = (v, g) => `${(v/g-1)*100 >= 0 ? "+" : ""}${fx((v/g-1)*100,1)} %`;
  $("#raOut").innerHTML = `
    <div class="tiles" style="margin-top:6px">
      <div class="tile"><div class="t">Rows with A_row, B_row</div><div class="v">${r.n}</div><div class="s">of ${r.n_total} · others are blank (filtered or not usable)</div></div>
      <div class="tile"><div class="t">A_row · global ${fmt(r.A,4)}</div><div class="v" style="font-size:18px;margin-top:10px">${fmt(sA.min,4)} – ${fmt(sA.max,4)}</div><div class="s">mean ${fmt(sA.mean,4)} · ${pct(sA.min,r.A)} to ${pct(sA.max,r.A)}</div></div>
      <div class="tile"><div class="t">B_row · global ${fmt(r.B,4)}</div><div class="v" style="font-size:18px;margin-top:10px">${fmt(sB.min,4)} – ${fmt(sB.max,4)}</div><div class="s">mean ${fmt(sB.mean,4)} · ${pct(sB.min,r.B)} to ${pct(sB.max,r.B)}</div></div>
      <div class="tile"><div class="t">Check: predicted − known O₂</div><div class="v">${r.max_check_error < 1e-6 ? "0" : fmt(r.max_check_error,3)} %</div><div class="s">largest over all rows${r.fallback ? ` · ${r.fallback} rows used “scale”` : ""}</div></div>
    </div>
    <div class="row" style="margin-bottom:16px">
      <a class="btn primary" href="/api/rowab/download?${q}&fmt=xlsx">Download Excel · all columns + A_row, B_row</a>
      <a class="btn" href="/api/rowab/download?${q}&fmt=csv">Download CSV</a>
      <span class="note">Every row and column of ${esc(RES.filename)}, with A_row and B_row added at the end.</span></div>
    <div class="grid g2">
      <div class="card"><div class="card-h"><h3>A_row vs pressure</h3></div><p class="desc">Each point is one row. Dashed line = global A.</p><div id="raA" style="min-height:260px"></div></div>
      <div class="card"><div class="card-h"><h3>B_row vs pressure</h3></div><p class="desc">Each point is one row. Dashed line = global B.</p><div id="raB" style="min-height:260px"></div></div>
    </div>
    <div id="raFull" style="margin-top:20px"></div>`;
  raTable(model, method);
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
const RT = {cols:[], rows:[], page:0, per:100, sort:null, dir:1, q:"", only:false, pct:true};
async function raTable(model, method){
  $("#raFull").innerHTML = `<p class="note">Loading table…</p>`;
  try {
    const t = await api("/api/rowab/table", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({model, method})});
    Object.assign(RT, {cols:t.columns, rows:t.rows, page:0, sort:null, dir:1});
    $("#raFull").innerHTML = `
      <div class="card-h" style="margin-bottom:10px"><h3>Full table · ${t.rows.length} rows · your ${t.columns.length - 3} columns + A_row, B_row</h3></div>
      <p class="hint">Every row and column of your file, with A_row and B_row at the end, exactly as in the download. Click a column title to sort.
        Blank A_row, B_row = row removed by the filter or not usable.</p>
      <div class="row" style="margin-bottom:10px">
        <div class="inp" style="width:260px;height:34px"><input id="rtQ" placeholder="Search any value…"></div>
        <label class="btn chip"><input type="checkbox" id="rtOnly"> Only rows with A_row, B_row</label>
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
  const n = RT.cols.length, iA = n - 2, iB = n - 1, gA = RA.A, gB = RA.B;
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
      RT.pct ? `<th style="${hl};color:#9ec5f4">A vs global</th><th style="${hl};color:#9ec5f4">B vs global</th>` : ""}</tr></thead>
    <tbody>${view.map(r => `<tr>${r.map((v,i) => `<td class="${i===0?"l":""}" style="${i>=iA?hl+";color:#fff":""}">${cell(v)}</td>`).join("")}${
      RT.pct ? `<td style="${hl}">${pc(r[iA], gA)}</td><td style="${hl}">${pc(r[iB], gB)}</td>` : ""}</tr>`).join("") ||
      `<tr><td class="l" colspan="${n + 2}" style="color:var(--muted)">No rows match.</td></tr>`}</tbody>`;
  document.querySelectorAll("#rtT th[data-k]").forEach(th => th.onclick = () => {
    const k = +th.dataset.k; RT.dir = RT.sort === k ? -RT.dir : 1; RT.sort = k; rtDraw(); });
  const withAB = RT.rows.filter(r => r[iA] !== null).length;
  $("#rtInfo").textContent = `${rows.length} of ${RT.rows.length} rows shown · ${withAB} have A_row, B_row`;
  $("#rtPage").textContent = `Page ${RT.page + 1} of ${pages}`;
  $("#rtPrev").disabled = RT.page === 0; $("#rtNext").disabled = RT.page >= pages - 1;
}
