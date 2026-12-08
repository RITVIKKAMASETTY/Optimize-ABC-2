"use strict";
/* Why A and B change with O₂ %: values per dataset, explanation fits, optional dataset summaries. Runs in the browser. */
const STORE = "o2trend.v1";
const PAL = ["#3987e5","#d95926","#199e70","#c98500","#d55181","#9085e9"];
let ROWS = [];          // {set, C, A, B, file, n, stats:{col:{mean,min,max,std}}}
const X = c => -Math.log(1 - c / 100);
const save = () => localStorage.setItem(STORE, JSON.stringify(ROWS));
try { ROWS = JSON.parse(localStorage.getItem(STORE)) || []; } catch { ROWS = []; }
const tick = v => Math.abs(v) < 1e-20 ? "0" : (Math.abs(v) < 1e-3 ? v.toExponential(1).replace("e-", "e−") : fmt(v, 3));

/* ---------- 1 · table ---------- */
function drawTable(){
  $("#vt").innerHTML = `<thead><tr><th class="l">Set</th><th>O₂ %</th><th>A</th><th>B</th><th class="l">Dataset file</th><th>Rows</th><th></th></tr></thead><tbody>${
    ROWS.map((r,i) => `<tr><td class="l"><input data-i="${i}" data-k="set" value="${esc(r.set ?? "")}"></td>
      <td><input data-i="${i}" data-k="C" value="${esc(r.C ?? "")}"></td><td><input data-i="${i}" data-k="A" value="${esc(r.A ?? "")}"></td>
      <td><input data-i="${i}" data-k="B" value="${esc(r.B ?? "")}"></td><td class="l" style="color:var(--text-2)">${esc(r.file || "—")}</td>
      <td>${r.n ?? "—"}</td><td><button class="del" data-del="${i}" title="Remove">×</button></td></tr>`).join("") ||
    `<tr><td class="l" colspan="7" style="color:var(--muted)">No values yet. Paste them, add rows, or load your example.</td></tr>`}</tbody>`;
  document.querySelectorAll("#vt input").forEach(inp => inp.addEventListener("input", () => {
    const r = ROWS[+inp.dataset.i], k = inp.dataset.k; r[k] = k === "set" ? inp.value : inp.value.trim(); save(); soon(); }));
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { ROWS.splice(+b.dataset.del, 1); save(); all(); });
}
let t; const soon = () => { clearTimeout(t); t = setTimeout(analyse, 250); };
function all(){ drawTable(); analyse(); drawDatasets(); }
$("#addRow").onclick = () => { ROWS.push({set: ROWS.at(-1)?.set || "Set 1"}); save(); all(); };
$("#clr").onclick = () => { if (!ROWS.length || confirm("Remove all values?")) { ROWS = []; save(); all(); } };
$("#ex").onclick = () => {
  [[20,6.875560e-5,2.400100e-4],[40,3.945900e-5,2.094300e-4],[60,3.447000e-5,1.999000e-4],[80,3.213100e-5,1.944455e-4],[94.5,3.112560e-5,1.918200e-4]]
    .forEach(([C,A,B]) => ROWS.push({set:"Combined", C, A, B}));
  save(); all(); toast("Example added: the combined A, B values");
};
$("#doPaste").onclick = () => {
  const set = $("#pasteSet").value.trim() || "Set 1"; let n = 0;
  for (const line of $("#paste").value.split(/\r?\n/)){
    const v = line.split(/[\t;,\s]+/).map(s => s.trim()).filter(Boolean);
    if (v.length < 3 || !isFinite(toNum(v[0])) || !isFinite(toNum(v[1])) || !isFinite(toNum(v[2]))) continue;   // header / notes skipped
    ROWS.push({set, C:toNum(v[0]), A:toNum(v[1]), B:toNum(v[2])}); n++;
  }
  save(); all(); $("#pasteMsg").textContent = `${n} rows added to “${set}”.`;
};

/* ---------- data per set ---------- */
function sets(){
  const m = new Map();
  for (const r of ROWS){
    const C = toNum(r.C), A = toNum(r.A), B = toNum(r.B);
    if (!(C > 0 && C < 100) || !(A > 0) || !(B > 0)) continue;
    const s = (r.set || "Set 1").trim(); if (!m.has(s)) m.set(s, []);
    m.get(s).push({C, A, B, X:X(C), R:A/B});
  }
  m.forEach(v => v.sort((a,b) => a.C - b.C));
  return [...m.entries()];
}

/* ---------- explanation shapes (all closed-form or a 1-D search, no libraries) ---------- */
const relRMSE = (f, y) => Math.sqrt(y.reduce((s,v,i) => s + (f[i]/v - 1)**2, 0) / y.length) * 100;
function linfit(x, y){ const n = x.length, mx = x.reduce((a,b)=>a+b,0)/n, my = y.reduce((a,b)=>a+b,0)/n;
  let sxy = 0, sxx = 0; x.forEach((v,i) => { sxy += (v-mx)*(y[i]-my); sxx += (v-mx)**2; }); const b = sxx ? sxy/sxx : 0; return {a: my - b*mx, b}; }
function shapes(P, key){
  const C = P.map(p=>p.C), Xs = P.map(p=>p.X), y = P.map(p=>p[key]), n = y.length, out = [];
  const mean = y.reduce((a,b)=>a+b,0)/n;
  out.push({id:"const", name:"Constant (ideal physics)", k:1, f:()=>mean, err:relRMSE(y.map(()=>mean), y), par:`${fmt(mean,4)}`,
    note:"What the textbook model expects: A and B are membrane properties and should not depend on O₂ %."});
  if (n >= 2){
    const L = linfit(Xs.map(x=>1/x), y.map(v=>1/v)), inf = 1/L.a, x0 = -L.b/L.a;       // 1/y = 1/inf − (x0/inf)/X
    if (inf > 0 && x0 < Math.min(...Xs)){
      const f = c => inf * X(c) / (X(c) - x0);
      out.push({id:"offset", name:"Offset: plateau × X / (X − x₀)", k:2, f, err:relRMSE(C.map(f), y), inf, x0,
        par:`plateau ${fmt(inf,4)}, x₀ = ${fx(x0,4)}`, note:"A constant part of the driving force (or current) is missing. Big effect at low O₂, fades at high O₂."});
    }
    const Lp = linfit(C.map(Math.log), y.map(Math.log)), a = Math.exp(Lp.a), p = Lp.b, fp = c => a * c**p;
    out.push({id:"power", name:"Power law: a · C^p", k:2, f:fp, err:relRMSE(C.map(fp), y), par:`p = ${fx(p,3)}`, note:"Smooth steady decrease. Has no plateau."});
  }
  if (n >= 3){
    let best = null;
    for (let i = 0; i <= 300; i++){
      const tau = 10 ** (i/300 * 2.5);                    // 1 … 316 %
      const e = C.map(c => Math.exp(-c/tau)), L = linfit(e, y), f = c => L.a + L.b*Math.exp(-c/tau), err = relRMSE(C.map(f), y);
      if (!best || err < best.err) best = {err, f, L, tau};
    }
    out.push({id:"plateau", name:"Plateau + decay: P + D·e^(−C/τ)", k:3, f:best.f, err:best.err, par:`plateau ${fmt(best.L.a,4)}, τ = ${fx(best.tau,1)} %`,
      note:"Describes the shape (fast drop, then flat) but does not say why."});
  }
  return out;
}

/* ---------- 2 + 3 · plots and explanation ---------- */
function analyse(){
  const S = sets(), xk = $("#xax").value, xl = xk === "C" ? "O₂ concentration (%)" : "X = −ln(1 − C/100)";
  const empty = msg => ["#chA","#chB","#chN","#chR"].forEach(s => $(s).innerHTML = `<p class="hint">${msg}</p>`);
  if (!S.length){ empty("Add A and B values in section 1."); $("#mt").innerHTML = ""; $("#story").innerHTML = ""; return; }
  const fits = S.map(([s, P]) => ({s, P, A:shapes(P,"A"), B:shapes(P,"B")}));
  const curve = (f, P) => { const lo = Math.min(...P.map(p=>p.C)), hi = Math.max(...P.map(p=>p.C)), pts = [];
    for (let i = 0; i <= 80; i++){ const c = lo + (hi-lo)*i/80; pts.push([xk === "C" ? c : X(c), f(c)]); } return pts; };
  const xv = p => xk === "C" ? p.C : p.X;
  for (const [id, key, lab] of [["#chA","A","A"],["#chB","B","B"]]){
    const series = [];
    fits.forEach((F, i) => { const col = PAL[i % PAL.length], off = F[key].find(m => m.id === "offset");
      series.push({name:F.s, type:"line", color:col, width:1.5, opacity:.5, pts:F.P.map(p=>[xv(p), p[key]])},
                  {name:F.s, type:"scatter", color:col, r:5, hideLegend:true, pts:F.P.map(p=>[xv(p), p[key], p.C])});
      if (off) series.push({name:`${F.s} · offset model`, type:"line", color:col, dash:"5 4", noHover:true, pts:curve(off.f, F.P)}); });
    plot($(id), {x:{label:xl}, y:{label:lab, fmt:tick}, series, tip:(p,s) => [`${s.name} · O₂ ${fmt(p[2] ?? p[0],4)} %`, `${lab} = ${fmt(p[1],5)}`]});
  }
  const ns = [];
  fits.forEach((F, i) => { const col = PAL[i % PAL.length];
    for (const [key, dash] of [["A",null],["B","5 4"]]){ const off = F[key].find(m => m.id === "offset"); if (!off) continue;
      ns.push({name:`${F.s} · ${key}`, type:"line", color:col, dash, pts:F.P.map(p=>[xv(p), p[key]/off.inf])},
              {name:`${F.s} · ${key}`, type:"scatter", color:col, r:4, hideLegend:true, pts:F.P.map(p=>[xv(p), p[key]/off.inf, p.C])}); } });
  if (ns.length){ ns.unshift({name:"", type:"line", color:"#555", width:1, noHover:true, noExtent:true, hideLegend:true, pts:[[-1e9,1],[1e9,1]]});
    plot($("#chN"), {x:{label:xl}, y:{label:"value ÷ plateau"}, series:ns, tip:(p,s) => [`${s.name} · O₂ ${fmt(p[2],4)} %`, `${fx(p[1],3)} × plateau`]}); }
  else $("#chN").innerHTML = `<p class="hint">Needs at least 2 O₂ levels per set.</p>`;
  plot($("#chR"), {x:{label:xl}, y:{label:"A / B"}, series:fits.flatMap((F,i) => [
      {name:F.s, type:"line", color:PAL[i % PAL.length], pts:F.P.map(p=>[xv(p), p.R])},
      {name:F.s, type:"scatter", color:PAL[i % PAL.length], r:4, hideLegend:true, pts:F.P.map(p=>[xv(p), p.R, p.C])}]),
    tip:(p,s) => [`${s.name} · O₂ ${fmt(p[2],4)} %`, `A/B = ${fx(p[1],4)}`]});

  // model table
  $("#mt").innerHTML = `<thead><tr><th class="l">Set</th><th class="l">Value</th><th class="l">Shape</th><th>Numbers</th><th>Error (rel. RMSE)</th><th class="l">Fitted values</th></tr></thead><tbody>${
    fits.flatMap(F => ["A","B"].flatMap(key => { const best = F[key].reduce((a,b) => b.err < a.err - 1e-9 && b.k <= 2 ? b : a, F[key][0]);
      return F[key].map(m => `<tr class="${m === best ? "best" : ""}"><td class="l">${esc(F.s)}</td><td class="l">${key}</td><td class="l">${m.name}${m === best ? " ✓" : ""}</td>
        <td>${m.k}</td><td>${fx(m.err,2)} %</td><td class="l" style="font-family:var(--mono);font-size:12px">${m.par}</td></tr>`); })).join("")}</tbody>`;
  $("#story").innerHTML = fits.map(story).join("");
}
function story(F){
  const P = F.P, n = P.length, oA = F.A.find(m => m.id === "offset"), oB = F.B.find(m => m.id === "offset"), cA = F.A[0], cB = F.B[0];
  if (n < 3) return `<div class="why"><h3>${esc(F.s)}</h3><p>Add at least 3 O₂ levels to compare the explanations.</p></div>`;
  const first = P[0], last = P[n-1];
  const knee = (x0, f) => Math.min(100, 100 * (1 - Math.exp(-x0 * (1 + 1/f))));   // where X/(X−x₀) ≤ 1 + f
  const cav = x0 => 100 * (1 - Math.exp(-x0));
  const miss = oA ? P.map(p => `${fmt(p.C,3)} %: ${fx(oA.x0/p.X*100,0)} %`).join(" · ") : "";
  return `<div class="why">
    <h3>${esc(F.s)} — what the numbers say</h3>
    <ul>
      <li>A at ${fmt(first.C,3)} % is <b>${fx(first.A/last.A,2)}×</b> A at ${fmt(last.C,3)} %; for B it is only <b>${fx(first.B/last.B,2)}×</b>.
        If A and B were true membrane constants they would not change at all (constant-model error: A ${fx(cA.err,1)} %, B ${fx(cB.err,1)} %).</li>
      ${oA ? `<li>The <b>offset</b> shape fits A with <b>${fx(oA.err,2)} %</b> error using only 2 numbers${oB ? ` (B: ${fx(oB.err,2)} %)` : ""}.
        It says the fitted A behaves like <b>plateau × X / (X − x₀)</b> with x₀ = ${fx(oA.x0,4)}${oB ? ` (B: x₀ = ${fx(oB.x0,4)})` : ""}.</li>
      <li>Share of the driving force that is “missing” at each O₂ % (x₀ / X for A): ${miss}. That is why the change is <b>large at low O₂ and fades at high O₂</b>:
        A is within 25 % of its plateau above about <b>${fx(knee(oA.x0,.25),0)} % O₂</b>, within 10 % above ${fx(knee(oA.x0,.10),0)} % and within 5 % above ${fx(knee(oA.x0,.05),0)} %.</li>` : `<li>The offset shape could not be fitted to these values.</li>`}
    </ul>
    <h3 style="margin-top:12px">Why this can happen</h3>
    <p>Each dataset is fitted on its own, so A and B absorb anything that makes the measured current differ from the ideal law
      I ∝ −ln(1 − C/100) = X. If a <b>constant part</b> of that driving force is missing, the current is too small by the same amount at every O₂ %.
      That amount is a big share of a small current (low O₂) and a tiny share of a large one (high O₂), so the fitted A and B are pushed up strongly at
      20 % and hardly at all at 80–95 %. Things that produce exactly this shape:</p>
    <ol>
      <li><b>O₂ left behind the diffusion barrier</b> (the pump does not take the cavity down to zero O₂). The driving force becomes
        X − X_cavity instead of X${oA ? `; x₀ = ${fx(oA.x0,3)} corresponds to about <b>${fx(cav(oA.x0),1)} % O₂</b> left in the cavity` : ""}. Check the pumping
        voltage: at low O₂ the sensor may not be on its limiting-current plateau.</li>
      <li><b>A constant current offset</b> in the measurement (zero offset, leakage, electronic background). Check the reading with no O₂ (e.g. in N₂).</li>
      <li><b>Different datasets</b>: if the 20 % file covered different pressures or altitudes than the others, A and B can differ for that reason alone.
        A is set mainly by the low-pressure rows (Knudsen regime) and B by the high-pressure rows. Attach the files in section 4 to check.</li>
    </ol>
    <p style="margin-top:8px">${oA && oB ? `A and B give different x₀ (${fx(oA.x0,3)} vs ${fx(oB.x0,3)}). Within one dataset A and B trade off against each other, so the fit can put most of the
      missing part into A; the shape is the same for both.` : ""} With only ${n} O₂ levels a good fit points to an explanation but does not prove it —
      the checks above (pumping voltage, zero reading, dataset ranges) decide.</p>
  </div>`;
}
$("#xax").onchange = analyse;

/* ---------- 4 · dataset files ---------- */
let FILES = [];         // {name, rows (raw), o2}
$("#dfiles").onchange = async e => {
  const list = [...e.target.files]; e.target.value = ""; if (!list.length) return;
  FILES = [];
  for (const f of list){
    try { const book = f.name.toLowerCase().endsWith(".csv") ? {x: parseCsv(await f.text())} : await readXlsx(await f.arrayBuffer());
      const rows = Object.values(book).find(r => r.length > 1) || []; FILES.push({name:f.name, rows, o2:""}); }
    catch(err){ toast(`${f.name}: ${err.message}`); }
  }
  $("#dinfo").textContent = `${FILES.length} file(s) loaded`; $("#dbox").classList.remove("hidden"); fillD();
};
$("#dhdr").onchange = fillD;
function headNames(){ const h = Math.max(1, +$("#dhdr").value || 1), s = new Set();
  FILES.forEach(f => (f.rows[h-1] || []).forEach(v => { if (v !== null && v !== "") s.add(String(v).trim()); })); return [...s]; }
function colVals(f, name){ const h = Math.max(1, +$("#dhdr").value || 1), j = (f.rows[h-1] || []).map(v => v == null ? "" : String(v).trim()).indexOf(name);
  return j < 0 ? null : f.rows.slice(h).map(r => toNum((r || [])[j])); }
function fillD(){
  const names = headNames(), keepO = $("#dO2").value, keepF = $("#fcol").value, keepC = new Set([...document.querySelectorAll("#dcols input:checked")].map(x => x.value));
  $("#dO2").innerHTML = `<option value="">None — I type O₂ per file</option>` + names.map(n => `<option${n===keepO?" selected":""}>${esc(n)}</option>`).join("");
  $("#fcol").innerHTML = `<option value="">No filter</option>` + names.map(n => `<option${n===keepF?" selected":""}>${esc(n)}</option>`).join("");
  $("#dcols").innerHTML = names.map(n => `<label class="btn chip"><input type="checkbox" value="${esc(n)}"${keepC.has(n)?" checked":""}> ${esc(n)}</label>`).join("") || `<span class="hint">No column names on that header row.</span>`;
  $("#dO2").onchange = fillList; fillList();
}
const median = a => { const v = a.filter(isFinite).sort((x,y)=>x-y); return v.length ? v[Math.floor(v.length/2)] : NaN; };
function fillList(){
  const oc = $("#dO2").value;
  FILES.forEach(f => { if (oc){ const v = colVals(f, oc); const m = v ? median(v) : NaN; f.o2 = isFinite(m) ? +(+m).toPrecision(6) : f.o2; } });
  $("#dlist").innerHTML = `<thead><tr><th class="l">File</th><th>Rows</th><th>O₂ % of this dataset</th></tr></thead><tbody>${FILES.map((f,i) =>
    `<tr><td class="l">${esc(f.name)}</td><td>${Math.max(0, f.rows.length - (+$("#dhdr").value || 1))}</td><td><input data-f="${i}" value="${esc(f.o2)}" style="text-align:right;background:transparent;border:0;color:var(--text);font:13px var(--mono)"></td></tr>`).join("")}</tbody>`;
  document.querySelectorAll("[data-f]").forEach(inp => inp.oninput = () => FILES[+inp.dataset.f].o2 = inp.value);
}
$("#dgo").onclick = () => {
  const cols = [...document.querySelectorAll("#dcols input:checked")].map(x => x.value);
  if (!cols.length){ $("#dmsg").textContent = "Tick at least one column to summarise."; return; }
  const set = $("#dset").value.trim() || "Set 1", fc = $("#fcol").value, fop = $("#fop").value, fv = toNum($("#fval").value);
  const ok = {">":(a,b)=>a>b, ">=":(a,b)=>a>=b, "<":(a,b)=>a<b, "<=":(a,b)=>a<=b, "=":(a,b)=>Math.abs(a-b)<1e-9};
  let done = 0, skipped = [];
  for (const f of FILES){
    const C = toNum(f.o2); if (!(C > 0 && C < 100)){ skipped.push(f.name); continue; }
    const fvals = fc ? colVals(f, fc) : null;
    const keep = i => !fvals || (isFinite(fvals[i]) && isFinite(fv) && ok[fop](fvals[i], fv));
    const stats = {}; let n = 0;
    for (const c of cols){
      const v = (colVals(f, c) || []).filter((x,i) => keep(i) && isFinite(x)); if (!v.length) continue;
      const m = v.reduce((a,b)=>a+b,0)/v.length; n = Math.max(n, v.length);
      stats[c] = {mean:m, min:Math.min(...v), max:Math.max(...v), std:Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/v.length), n:v.length};
    }
    let row = ROWS.find(r => (r.set || "Set 1").trim() === set && Math.abs(toNum(r.C) - C) < 0.25);
    if (!row){ row = {set, C}; ROWS.push(row); }
    Object.assign(row, {file:f.name, n, stats}); done++;
  }
  save(); all();
  $("#dmsg").textContent = `${done} file(s) summarised and attached to “${set}”.` + (skipped.length ? ` Skipped (no O₂ %): ${skipped.join(", ")}.` : "");
};
function drawDatasets(){
  const withStats = ROWS.filter(r => r.stats && Object.keys(r.stats).length && isFinite(toNum(r.C)));
  if (!withStats.length){ $("#dout").innerHTML = ""; return; }
  const cols = [...new Set(withStats.flatMap(r => Object.keys(r.stats)))];
  const setsN = [...new Set(withStats.map(r => (r.set || "Set 1").trim()))];
  const corr = (c, key) => { const p = withStats.filter(r => r.stats[c] && toNum(r[key]) > 0).map(r => [r.stats[c].mean, toNum(r[key])]);
    if (p.length < 3) return NaN; const mx = p.reduce((s,q)=>s+q[0],0)/p.length, my = p.reduce((s,q)=>s+q[1],0)/p.length;
    let sxy=0,sxx=0,syy=0; p.forEach(([x,y]) => { sxy+=(x-mx)*(y-my); sxx+=(x-mx)**2; syy+=(y-my)**2; }); return sxx && syy ? sxy/Math.sqrt(sxx*syy) : NaN; };
  $("#dout").innerHTML = `
    <p class="sub-h">Summary of each attached dataset (after the filter)</p>
    <div class="tbl"><table><thead><tr><th class="l">Set</th><th>O₂ %</th><th class="l">File</th><th>Rows</th>${cols.map(c => `<th>${esc(c)}: mean</th><th>min – max</th>`).join("")}</tr></thead><tbody>${
      withStats.sort((a,b) => toNum(a.C) - toNum(b.C)).map(r => `<tr><td class="l">${esc(r.set)}</td><td>${fmt(toNum(r.C),4)}</td><td class="l">${esc(r.file)}</td><td>${r.n}</td>${
        cols.map(c => r.stats[c] ? `<td>${fmt(r.stats[c].mean,5)}</td><td>${fmt(r.stats[c].min,4)} – ${fmt(r.stats[c].max,4)}</td>` : `<td class="dim">—</td><td class="dim">—</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="hint" style="margin-top:8px">Correlation across datasets between each column's mean and A / B: ${cols.map(c => `<b>${esc(c)}</b> A r = ${fx(corr(c,"A"),2)}, B r = ${fx(corr(c,"B"),2)}`).join(" · ")}.
      With only a few datasets this is a hint, not proof. Look for a column whose range at the low O₂ % is clearly different from the others.</p>
    <div class="grid g2" style="margin-top:12px">${cols.map((c,i) => `<div class="card"><div class="card-h"><h3>${esc(c)} in each dataset</h3></div><p class="desc">Dot = mean, bar = lowest to highest value in that dataset.</p><div id="dc${i}" style="min-height:260px"></div></div>`).join("")}</div>`;
  cols.forEach((c, i) => {
    const series = [];
    setsN.forEach((s, j) => { const col = PAL[j % PAL.length], rs = withStats.filter(r => (r.set || "Set 1").trim() === s && r.stats[c]);
      rs.forEach(r => series.push({name:"range", type:"line", color:col, width:3, opacity:.45, noHover:true, hideLegend:true, pts:[[toNum(r.C), r.stats[c].min],[toNum(r.C), r.stats[c].max]]}));
      series.push({name:s, type:"scatter", color:col, r:5, pts:rs.map(r => [toNum(r.C), r.stats[c].mean, r.stats[c].min, r.stats[c].max, r.n])}); });
    plot($(`#dc${i}`), {x:{label:"O₂ concentration (%)"}, y:{label:c}, series, tip:(p,s) => [`${s.name} · O₂ ${fmt(p[0],4)} % · ${p[4]} rows`, `mean ${fmt(p[1],5)}`, `range ${fmt(p[2],5)} – ${fmt(p[3],5)}`]});
  });
}

all();
