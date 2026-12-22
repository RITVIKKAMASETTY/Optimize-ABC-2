"""Builds report.html (then report.pdf via Chrome) in the layout of the reference internship report.
Run: python report/compute.py && python report/build.py"""
import json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(HERE, "results.json")))
M = {m["key"]: m for m in R["models"]}

# ---------- people and places (bracketed items: replace before submitting) ----------
NAME = "Ritvik K"
DEGREE = "B.E., Artificial Intelligence and Machine Learning"
COLLEGE = "Dayananda Sagar College of Engineering, Bengaluru"
LAB = "Defence Bio-Engineering &amp; Electro Medical Laboratory (DEBEL)"
ORG = "Defence Research and Development Organisation (DRDO)"
ADDRESS = "C.V. Raman Nagar, Bangalore - 560093"
GUIDE = "Amrit Roy"
GUIDE_DES = "Scientist ‘E’"
TITLE = "Physics-Based Estimation of Oxygen Concentration from a Zirconia Sensor Using Optimized Diffusion Coefficients"

f = lambda v, d=3: f"{v:.{d}f}"

# ---------- tiny MathML helpers ----------
def mi(x): return f"<mi>{x}</mi>"
def mn(x): return f"<mn>{x}</mn>"
def mo(x): return f"<mo>{x}</mo>"
def row(*xs): return "<mrow>" + "".join(xs) + "</mrow>"
def frac(a, b): return f"<mfrac>{a}{b}</mfrac>"
def sub(a, b): return f"<msub>{a}{b}</msub>"
def sup(a, b): return f"<msup>{a}{b}</msup>"
def sqrt(a): return f"<msqrt>{a}</msqrt>"
def par(*xs): return row(mo("("), *xs, mo(")"))
def brk(*xs): return row(mo("["), *xs, mo("]"))
def txt(x): return f"<mtext>{x}</mtext>"
Dk, Db, Deff, Db1 = sub(mi("D"), mi("k")), sub(mi("D"), mi("b")), sub(mi("D"), mi("eff")), sub(mi("D"), mn("b1"))
lnC = row(mi("ln"), par(mn("1"), mo("−"), frac(mi("C"), mn("100"))))
EQN = [0]
def eq(body, label=None):
    EQN[0] += 1
    return f'<div class="eq"><math display="block">{body}</math><span class="eqn">({EQN[0]})</span></div>'

def table(caption, head, rows, cls=""):
    TBL[0] += 1
    h = "".join(f"<th>{x}</th>" for x in head)
    b = "".join("<tr>" + "".join(f"<td>{x}</td>" for x in r) + "</tr>" for r in rows)
    return f'<div class="tbl {cls}"><div class="cap">Table {TBL[0]}: {caption}</div><table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>'
TBL = [0]
FIG = [0]
def fig(src, caption, w="100%"):
    FIG[0] += 1
    return f'<figure><img src="{src}" style="width:{w}"><figcaption>Figure {FIG[0]}: {caption}</figcaption></figure>'

SEC = [0, 0]
TOC = []
def h1(t):
    SEC[0] += 1; SEC[1] = 0; i = f"s{SEC[0]}"; TOC.append((1, f"{SEC[0]}", t, i))
    return f'<h1 id="{i}" class="newpage-soft"><span class="n">{SEC[0]}</span>{t}</h1>'
def h2(t):
    SEC[1] += 1; i = f"s{SEC[0]}_{SEC[1]}"; TOC.append((2, f"{SEC[0]}.{SEC[1]}", t, i))
    return f'<h2 id="{i}"><span class="n">{SEC[0]}.{SEC[1]}</span>{t}</h2>'
def h3(t): return f"<h3>{t}</h3>"
def p(t, cls=""): return f'<p class="{cls}">{t}</p>'
def ul(items): return "<ul>" + "".join(f"<li>{x}</li>" for x in items) + "</ul>"

ab3, note, th = M["AB"], M["note"], M["theory"]
best_lv = [x for x in R["per_level"] if 30 <= x["C"] <= 75 and not x["flag"]]
Bmin, Bmax = min(x["B_note"] for x in best_lv), max(x["B_note"] for x in best_lv)
l21 = next(x for x in R["per_level"] if x["C"] == 21)
sh = R["share"]; share = lambda *cs: round(sum(sh[str(float(c))] for c in cs))
sub40 = R["subsets"][-1]

# ---------- front matter ----------
front = f"""
<div class="page-src title-page">
  <div class="t-small">Internship Report on</div>
  <div class="t-big">{TITLE}</div>
  <div class="t-at">AT</div>
  <div class="t-lab"><b>{LAB}</b><br><b>{ORG}</b><br>{ADDRESS}</div>
  <div class="t-sub">Submitted by</div>
  <div class="t-name">{NAME}</div>
  <div class="t-inst">{DEGREE}<br>{COLLEGE}</div>
  <div class="t-sub">Under the Guidance of</div>
  <div class="t-guide">{GUIDE}, {GUIDE_DES}</div>
</div>
<div class="page-src">
  <h1 class="un">Declaration</h1>
  {p(f'I, <b>{NAME}</b>, hereby declare that the work presented in this report titled <i>"{TITLE}"</i> is my original work carried out during my <b>internship</b> at the <b>{LAB}</b>, a constituent laboratory of the <b>{ORG}</b>, Ministry of Defence, Government of India.', 'first')}
  {p('I further declare that this work has not been submitted to any other institution or university for the award of any degree, diploma, or certificate. All information from other sources has been duly acknowledged, and the software developed in this project is available for review and reproducibility.')}
  <div class="sig"><b>{NAME}</b><br><b>Signature</b></div>
</div>
<div class="page-src">
  <h1 class="un">Acknowledgement</h1>
  {p(f'I, <b>{NAME}</b>, would like to express my sincere gratitude to the following individuals and institutions for their invaluable support and guidance during my internship at the <b>{LAB}</b>, a constituent laboratory of the <b>{ORG}</b>, Ministry of Defence, Government of India.', 'first')}
  {p('I extend my heartfelt thanks to <b>Dr. R. Indushekar</b>, Director, DEBEL, for providing me with the opportunity to intern at this prestigious laboratory.')}
  {p('I am grateful to <b>Dr. A. Aparna G. Sastry</b>, Scientist ‘F’, Group Head (HRD), for the constant support and assistance throughout my internship, which greatly facilitated a smooth learning experience.')}
  {p(f'My deepest appreciation goes to my mentor, <b>Mr. {GUIDE}</b>, {GUIDE_DES}, DEBEL, for the guidance, insightful suggestions and continuous encouragement throughout this project. The expertise and timely feedback I received were instrumental in shaping the direction and successful completion of this project, from the sensor physics to the choice of constants and the interpretation of the measurements.')}
  {p(f'I also wish to acknowledge <b>Dayananda Sagar College of Engineering, Bengaluru</b>, and the Department of Artificial Intelligence and Machine Learning for providing me with the opportunity to pursue this internship. The emphasis on practical, hands-on learning significantly contributed to my professional growth during this period.')}
</div>
<div class="page-src">
  <h1 class="un">Abstract</h1>
  {p(f'This report documents the work performed during my internship on the estimation of oxygen concentration from a zirconia limiting-current oxygen sensor. The sensor current is described by a diffusion model in which oxygen reaches the electrode through a microhole by a combination of Knudsen and bulk (molecular) diffusion. Because the ideal theory does not reproduce the measured currents, two correction coefficients, A for the Knudsen term and B for the bulk term, were introduced into the Bosanquet relation and estimated from experimental data. Measurements at {R["n_pressures"]} pressures between {R["P_range"][0]:g} and {R["P_range"][1]:g} mbar and {len(R["levels"])} oxygen concentrations between 21 % and 95 % were used. Five fitting strategies were compared: optimizing A alone, B alone, A and B together, a single common factor, and a linear least-squares fit on the effective diffusion coefficient. Optimizing A and B together gave the lowest error, A = {f(ab3["A"],3)} and B = {f(ab3["B"],3)}, with a root-mean-square error of {f(ab3["RMSE"],2)} % O<sub>2</sub> on {R["n_used"]} readings, against {f(th["RMSE"],1)} % for the uncorrected theory. The remaining error is concentrated at 21 % and at the 80–85 % readings. An offline web application was also developed to load any measurement file, run all fits, compute per-reading coefficients and export the results.', 'first')}
</div>
<div class="page-src"><h1 class="un">Contents</h1><div id="toc"></div></div>
"""

# ---------- body ----------
cons = [("T", "Operating temperature", "823 K (550 °C)"), ("R", "Gas constant", "8.3135 J mol<sup>−1</sup> K<sup>−1</sup>"),
        ("F", "Faraday constant", "96485 C mol<sup>−1</sup>"), ("a", "Microhole radius", "12.5 × 10<sup>−6</sup> m"),
        ("S", "Microhole area, π a<sup>2</sup>", f'{R["consts"]["S"]*1e10:.4f} × 10<sup>−10</sup> m<sup>2</sup>'),
        ("L", "Microhole length", "350 × 10<sup>−6</sup> m"), ("M", "Oxygen molecular weight", "32"),
        ("D<sub>0</sub>", "Reference diffusion coefficient", "1.98 × 10<sup>−5</sup>"), ("α", "Temperature exponent", "1.624"),
        ("P", "Pressure", "input (mbar)"), ("I", "Sensor current", "input (µA)"), ("C", "Oxygen concentration", "input (%)")]

order = ["theory", "A_only", "B_only", "AB", "K", "avg", "note"]
labels = {"theory": "Theory (A = B = 1)", "A_only": "1. Optimize A (B = 1)", "B_only": "2. Optimize B (A = 1)", "AB": "3. Optimize A and B",
          "K": "4. Common factor K (A = B)", "avg": "Average of 1–4", "note": "5. Linear fit on 1/D<sub>eff</sub>"}
model_rows = [[labels[k], f(M[k]["A"], 4), f(M[k]["B"], 4), f(M[k]["RMSE"], 2), f(M[k]["MAE"], 2), f(M[k]["MaxAE"], 2),
               f(M[k]["R2"], 4), f(M[k]["LOPO"], 2)] for k in order]
lvl_rows = [[f'{x["C"]:g}{" *" if x["flag"] else ""}', x["n"], f(x["A_note"]), f(x["B_note"]), f(x["err_note"], 2), f(x["A3"]), f(x["B3"]), f(x["err3"], 2)]
            for x in R["per_level"]]
sub_rows = [[s["tag"], s["n"], f(s["A"]), f(s["B"]), f(s["RMSE"], 2)] for s in R["subsets"]]
share_rows = [[f"{int(float(k))}", f'{R["bias3"][k]:+.2f}', f"{v:.0f}"] for k, v in sorted(R["share"].items(), key=lambda kv: float(kv[0]))]

X = row(mi("X"), mo("="), mo("−"), lnC)
K_ = row(mi("K"), mo("="), frac(row(mi("I"), mi("R"), mi("T"), mi("L")), row(mn("4"), mi("F"), mi("S"), mi("P"))))

body = f"""
{h1("Introduction")}
{p("Oxygen sensing is essential in combustion control, industrial process monitoring and life-support systems, where the oxygen content of a gas must be known quickly and reliably over a wide range of pressures. Zirconia-based limiting-current sensors are attractive for this purpose: an oxygen-ion-conducting zirconia electrolyte pumps oxygen away from the electrode, and a small diffusion barrier, here a microhole, limits the rate at which oxygen can reach it. The resulting limiting current depends on the oxygen concentration, the pressure and the temperature, so the concentration can be recovered from a current measurement.", "first")}
{p("The physics of this barrier is well known in outline. Depending on the pressure and the hole size, oxygen moves either by Knudsen diffusion, where molecules collide mostly with the walls, or by bulk (molecular) diffusion, where they collide mostly with each other, and in practice by a mixture of both. In a real sensor, however, fabrication tolerances, the electrode and the operating conditions mean that the ideal equations do not reproduce the measured currents exactly.")}
{p("The objective of this internship was therefore to build a physics-based inverse model that predicts the oxygen concentration from the measured pressure and current, and to calibrate it on experimental data. Two correction coefficients, A for the Knudsen term and B for the bulk term, were introduced into the diffusion relation and estimated by optimization, so that the model keeps its physical structure rather than being replaced by a generic regression. The work covers the formulation of the model, the comparison of several fitting strategies, the analysis of where the remaining error comes from, and an offline software tool that makes the calibration repeatable on new measurement files.")}

{h1("Related Work")}
{p("Gas-diffusion-limited solid-electrolyte oxygen sensors were analysed by Dietz [1], who related the limiting current to the diffusion regime of the barrier and showed how the geometry of the diffusion path determines the sensor response. Usui et al. [2] described limiting-current zirconia sensors for high oxygen concentrations and the logarithmic dependence of the limiting current on concentration, −ln(1 − C/100), that also underlies the model used in this work.", "first")}
{p("For diffusion through narrow pores in the transition between the Knudsen and molecular regimes, the effective diffusion coefficient is commonly approximated by the Bosanquet relation, in which the resistances of the two mechanisms add, 1/D<sub>eff</sub> = 1/D<sub>k</sub> + 1/D<sub>b</sub> [3]. The temperature dependence of bulk diffusion coefficients, of the form T<sup>α</sup>, is well established from kinetic theory and empirical correlations [4].")}
{p("Estimating physical coefficients from measurements is a non-linear least-squares problem. The Levenberg–Marquardt method [5, 6], which blends Gauss–Newton steps with gradient descent, is the standard choice for such problems and was used here. Together, these works provide the physical model and the numerical method on which the calibration in this report is built.")}

{h1("Dataset")}
{h2("Overview")}
{p(f'The calibration data consist of limiting-current measurements of the zirconia sensor at {R["n_pressures"]} pressures between {R["P_range"][0]:g} and {R["P_range"][1]:g} mbar for {len(R["levels"])} oxygen concentrations: {", ".join(f"{x:g}" for x in R["levels"][:-1])} and {R["levels"][-1]:g} %. This gives {R["n_all"]} readings, with currents between {R["I_range_uA"][0]:.1f} and {R["I_range_uA"][1]:.1f} µA. Figure 1 shows the measured current for every concentration.', 'first')}
{h2("Data Collection")}
{p("The sensor was operated at 823 K (550 °C). At each oxygen concentration the pressure was varied in steps and the limiting current was recorded. The readings were recorded by hand in the laboratory notebook and transcribed into an Excel workbook, with one column per concentration and one row per pressure. Separately, coefficients obtained on two sensor units, PST-18 and PST-20, were collected for comparison.", "first")}
{fig("fig1_current.svg", "Measured sensor current against pressure for each oxygen concentration. The 60 % series (faded) lies below the 55 % series at every pressure.")}
{h2("Format and Labels")}
{p("Each reading has three values used by the model: the pressure P (mbar), the sensor current I (µA) and the known oxygen concentration C (%), which acts as the label to be reproduced. In the software tool developed for this work (Section 9), a reading can also be given as a voltage across a resistor, I = V/R, together with additional columns such as heater temperature or altitude, and any column can be used to filter the rows, for example to keep only readings with a heater temperature above 495 °C.", "first")}
{h2("Data Quality")}
{p(f'Three groups of readings were found to be inconsistent with the rest of the data and with the physics of the sensor:', 'first')}
{ul(["the entire <b>60 %</b> column has lower currents than the 55 % column at every pressure, and behaves like a concentration of about 49 %;",
     "the first three <b>95 %</b> readings (56.89, 62.65 and 65.71 mbar) are far below the rest of that column;",
     "the <b>80 %</b> and <b>85 %</b> columns show sudden steps in current (for example 99.6 to 129.8 µA at 85 % between 128.5 and 144.2 mbar), which are not explained by the change in pressure."])}
{p(f'The 60 % column and the first three 95 % readings ({R["n_all"]-R["n_used"]} readings) were excluded, leaving <b>{R["n_used"]}</b> readings for calibration. The 80 % and 85 % columns were kept, but flagged for checking against the original notebook.')}
{h2("Relevance to the Study")}
{p("The dataset covers a wide range of pressures, which is what allows the Knudsen and bulk contributions to be separated: at low pressure the Knudsen term dominates the diffusion resistance, and at high pressure the bulk term does. The wide range of concentrations, from air (21 %) to nearly pure oxygen, makes it possible to test whether a single pair of coefficients describes the sensor over its whole operating range.", "first")}

{h1("Methodology")}
{p("This section describes the physical model, the correction coefficients, the optimization procedures and the evaluation metrics.", "first")}
{h2("Physical Model")}
{p("The limiting current of the sensor is related to the effective diffusion coefficient of the microhole by", "first")}
{eq(row(mi("I"), mo("="), mo("−"), frac(row(mn("4"), mi("F"), mi("S"), mi("P"), Deff), row(mi("R"), mi("T"), mi("L"))), lnC))}
{p("where S = π a<sup>2</sup> is the cross-sectional area of the microhole and L its length. The Knudsen and bulk diffusion coefficients are", "cont")}
{eq(row(Dk, mo("="), frac(row(mn("2"), mi("a")), mn("3")), sqrt(frac(row(mn("8"), mi("R"), mi("T")), row(mi("π"), mi("M"))))))}
{eq(row(Db1, mo("="), sub(mi("D"), mn("0")), sup(par(frac(mi("T"), mn("273"))), mi("α")), mo(",&nbsp;&nbsp;&nbsp;&nbsp;"), Db, mo("="), frac(Db1, mi("P"))))}
{p("with P in bar in the bulk term, so that the bulk diffusion coefficient falls in inverse proportion to pressure. The constants used are listed in Table 1. With these values, 1/D<sub>k</sub> = " + f'{R["consts"]["invDk"]:.2f}' + " and 1/D<sub>b</sub> = " + f'{R["consts"]["invDb_per_mbar"]*1000:.0f}' + " × 10<sup>−3</sup> · P (P in mbar), and the prefactor 4FS/(RTL) is " + f'{R["consts"]["K"]:.1f}' + " when I is in µA and P in mbar.", "cont")}
{table("Sensor and model constants.", ["Symbol", "Quantity", "Value"], [[a, b, c] for a, b, c in cons], "narrow")}
{h2("Modified Bosanquet Relation")}
{p("The two diffusion mechanisms are combined in series. In the ideal Bosanquet relation, 1/D<sub>eff</sub> = 1/D<sub>k</sub> + 1/D<sub>b</sub>. To account for the non-ideal behaviour of the real sensor, two correction coefficients are introduced:", "first")}
{eq(row(frac(mn("1"), Deff), mo("="), frac(mi("A"), Dk), mo("+"), frac(mi("B"), Db)))}
{p("A = B = 1 recovers the ideal theory. Substituting (4) into (1) and solving for C gives the inverse model used for prediction:", "cont")}
{eq(row(mi("C"), mo("="), mn("100"), brk(mn("1"), mo("−"), mi("exp"), par(mo("−"), frac(row(mi("I"), mi("R"), mi("T"), mi("L")), row(mn("4"), mi("F"), mi("S"), mi("P"))), par(frac(mi("A"), Dk), mo("+"), frac(mi("B"), Db))))))}
{p("Only the pressure and current are needed at prediction time; the temperature and geometry are fixed by the sensor.", "cont")}
{h2("Optimization of A and B")}
{p("For every calibration reading the model predicts a concentration, and the coefficients are chosen to minimize the sum of squared concentration errors:", "first")}
{eq(row(mi("Loss"), par(mi("A"), mo(","), mi("B")), mo("="), row("<munder><mo>∑</mo><mi>i</mi></munder>"), sup(par(sub(mi("C"), row(mi("pred"), mo(","), mi("i"))), mo("−"), sub(mi("C"), row(mi("known"), mo(","), mi("i")))), mn("2"))))}
{p("The minimization uses the Levenberg–Marquardt method [5, 6]. At each iteration the step Δ in the parameters solves", "cont")}
{eq(row(par(sup(mi("J"), mi("T")), mi("J"), mo("+"), mi("λ"), mo("·"), mi("diag"), par(sup(mi("J"), mi("T")), mi("J"))), mi("Δ"), mo("="), mo("−"), sup(mi("J"), mi("T")), mi("r")))}
{p("where r is the vector of concentration errors and J its Jacobian. λ is reduced after a successful step and increased after a failed one. The search runs on log A and log B, which keeps both coefficients positive. It is started from two points, the ideal theory (A = B = 1) and a closed-form linear least-squares estimate, and the better result is kept. Five calibration conditions were compared:", "cont")}
{ul(["<b>Condition 1</b>: A optimized with B fixed at 1;", "<b>Condition 2</b>: B optimized with A fixed at 1;",
     "<b>Condition 3</b>: A and B optimized together;", "<b>Condition 4</b>: a single factor K = A = B, that is K/D<sub>eff</sub> = 1/D<sub>k</sub> + 1/D<sub>b</sub>;",
     "<b>Condition 5</b>: the linear least-squares fit used in the laboratory notebook, described below."])}
{p("The average of the coefficients from conditions 1 to 4 was also evaluated. Condition 5 rearranges (1) and (4) into a relation that is linear in A and B:", "cont")}
{eq(row(mi("y"), mo("="), mi("A"), sub(mi("x"), mn("1")), mo("+"), mi("B"), sub(mi("x"), mn("2")), mo(",&nbsp;&nbsp;&nbsp;"), mi("y"), mo("="), frac(mn("1"), Deff), mo("="), frac(row(mo("−"), mn("4"), mi("F"), mi("S"), mi("P"), lnC), row(mi("I"), mi("R"), mi("T"), mi("L"))), mo(",&nbsp;&nbsp;&nbsp;"), sub(mi("x"), mn("1")), mo("="), frac(mn("1"), Dk), mo(",&nbsp;&nbsp;"), sub(mi("x"), mn("2")), mo("="), frac(mn("1"), Db)))}
{p("and solves it by ordinary least squares in one step. It minimizes the error in 1/D<sub>eff</sub> rather than in concentration, so its coefficients differ slightly from those of condition 3.", "cont")}
{h2("Per-Reading Coefficients")}
{p("For analysis, a coefficient can also be computed for every individual reading so that the reading's known concentration is reproduced exactly. Writing the exponent of (5) as A·p + B·q, with", "first")}
{eq(row(X, mo(",&nbsp;&nbsp;&nbsp;"), K_, mo(",&nbsp;&nbsp;&nbsp;"), mi("p"), mo("="), frac(mi("K"), Dk), mo(",&nbsp;&nbsp;&nbsp;"), mi("q"), mo("="), frac(mi("K"), Db)))}
{p("each reading gives one equation, A·p + B·q = X. When one coefficient is fixed it can be solved directly: A = (X − q)/p with B = 1, B = (X − p)/q with A = 1, and K = X/(p + q) when A = B. When both are free, the reading's coefficients are taken as the values closest, in relative terms, to the global A and B that satisfy the equation. With a = A<sub>row</sub>/A, b = B<sub>row</sub>/B, w<sub>1</sub> = A·p and w<sub>2</sub> = B·q:", "cont")}
{eq(row(mi("a"), mo("="), mn("1"), mo("+"), frac(row(sub(mi("w"), mn("1")), mi("r")), row(sup(sub(mi("w"), mn("1")), mn("2")), mo("+"), sup(sub(mi("w"), mn("2")), mn("2")))), mo(",&nbsp;&nbsp;&nbsp;"), mi("b"), mo("="), mn("1"), mo("+"), frac(row(sub(mi("w"), mn("2")), mi("r")), row(sup(sub(mi("w"), mn("1")), mn("2")), mo("+"), sup(sub(mi("w"), mn("2")), mn("2")))), mo(",&nbsp;&nbsp;&nbsp;"), mi("r"), mo("="), mi("X"), mo("−"), par(sub(mi("w"), mn("1")), mo("+"), sub(mi("w"), mn("2")))))}
{p("Readings dominated by Knudsen diffusion (low pressure) mainly adjust A, and readings dominated by bulk diffusion (high pressure) mainly adjust B. These per-reading values use the known concentration and are therefore a diagnostic, not a prediction method.", "cont")}
{h2("Evaluation Metrics")}
{p("The fits were evaluated with the root-mean-square error, the mean absolute error and the coefficient of determination of the predicted concentration:", "first")}
{eq(row(mi("RMSE"), mo("="), sqrt(row(frac(mn("1"), mi("N")), "<munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>N</mi></munderover>", sup(par(sub(mi("C"), row(mi("pred"), mo(","), mi("i"))), mo("−"), sub(mi("C"), row(mi("known"), mo(","), mi("i")))), mn("2"))))))}
{eq(row(mi("MAE"), mo("="), frac(mn("1"), mi("N")), "<munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>N</mi></munderover>", row(mo("|"), sub(mi("C"), row(mi("pred"), mo(","), mi("i"))), mo("−"), sub(mi("C"), row(mi("known"), mo(","), mi("i"))), mo("|"))))}
{eq(row(sup(mi("R"), mn("2")), mo("="), mn("1"), mo("−"), frac(row("<munder><mo>∑</mo><mi>i</mi></munder>", sup(par(sub(mi("C"), row(mi("pred"), mo(","), mi("i"))), mo("−"), sub(mi("C"), row(mi("known"), mo(","), mi("i")))), mn("2"))), row("<munder><mo>∑</mo><mi>i</mi></munder>", sup(par(sub(mi("C"), row(mi("known"), mo(","), mi("i"))), mo("−"), "<mover><mi>C</mi><mo>‾</mo></mover>"), mn("2"))))))}
{p("To check that the coefficients generalize, a leave-one-pressure-out test was also run: the model is refitted without one pressure level and then used to predict the readings at that pressure, for every pressure in turn.", "cont")}

{h1("Results")}
{p(f'Table 2 summarizes the coefficients and errors of all conditions on the {R["n_used"]} calibration readings. Optimizing A and B together (condition 3) gives the lowest error, <b>A = {f(ab3["A"])}</b> and <b>B = {f(ab3["B"])}</b>, with an RMSE of <b>{f(ab3["RMSE"],2)} % O<sub>2</sub></b> and R<sup>2</sup> = {f(ab3["R2"],4)}. The linear fit of condition 5 is very close (A = {f(note["A"])}, B = {f(note["B"])}, RMSE {f(note["RMSE"],2)} %). The uncorrected theory has an RMSE of {f(th["RMSE"],1)} %, which confirms that correction coefficients are required. The errors on unseen pressures are almost identical to the fitted errors, so the coefficients are not over-fitted to particular pressures. A search over about 42,000 pairs of A and B confirmed that no other pair gives a lower error than condition 3.', 'first')}
{table("Global coefficients and errors of each calibration condition (" + str(R["n_used"]) + " readings; errors in % O<sub>2</sub>).",
       ["Condition", "A", "B", "RMSE", "MAE", "Max", "R<sup>2</sup>", "Unseen P"], model_rows)}
{p(f'Removing the pressure dependence of the bulk term (D<sub>b</sub> = D<sub>b1</sub> instead of D<sub>b1</sub>/P) raises the error of condition 3 to {R["no_pressure_RMSE"]:.1f} %, and A and B can then no longer be separated, because both terms scale in the same way. Including all {R["n_all"]} readings, with the suspect ones, gives A = {f(R["all378"]["A"])}, B = {f(R["all378"]["B"])} and an RMSE of {R["all378"]["RMSE"]:.2f} %.')}
{fig("fig2_parity.svg", "Predicted against known concentration for the uncorrected theory and for condition 3. The dashed line marks perfect agreement.")}
{p("Fitting each concentration separately shows how A and B depend on the oxygen level (Table 3 and Figure 3). Between 30 % and 75 % the bulk coefficient is stable, between " + f"{Bmin:.1f} and {Bmax:.1f}" + ", while at 21 % it rises to " + f'{l21["B_note"]:.1f}' + ". The flagged columns (60 %, 80 % and 85 %) also stand out.")}
{table("Coefficients fitted on each concentration separately (* = flagged readings).", ["O<sub>2</sub> %", "Rows", "A (fit 5)", "B (fit 5)", "RMSE", "A (cond. 3)", "B (cond. 3)", "RMSE"], lvl_rows)}
{fig("fig3_ab_levels.svg", "Coefficients A and B fitted on each concentration separately. Shaded bands mark the flagged 60 %, 80 % and 85 % readings.")}
{p(f'Figure 4 and Table 4 show where the error of condition 3 comes from. The 21 % readings are predicted too low and the 30–35 % readings too high. Together with the 80–85 % readings, these account for most of the squared error: 21 % contributes {share(21)} %, 30–35 % contribute {share(30,35)} % and 80–85 % contribute {share(80,85)} % of the total. Fitting only the 40–75 % range reduces the RMSE to {sub40["RMSE"]:.2f} % with A = {f(sub40["A"])} and B = {f(sub40["B"])} (Table 5).')}
{fig("fig4_bias.svg", "Mean prediction error at each concentration for condition 3.")}
{table("Mean error and share of the squared error at each concentration (condition 3).", ["O<sub>2</sub> %", "Mean error (% O<sub>2</sub>)", "Share of squared error (%)"], share_rows, "narrow")}
{table("Condition 3 fitted on subsets of the data.", ["Readings used", "Rows", "A", "B", "RMSE (% O<sub>2</sub>)"], sub_rows)}
{p(f'Per-reading coefficients computed from condition 3 (Section 4.4) reproduce every known concentration exactly and lie between {R["rowab"]["A"][0]:.2f} and {R["rowab"]["A"][1]:.2f} for A and between {R["rowab"]["B"][0]:.1f} and {R["rowab"]["B"][1]:.1f} for B. With B fixed at 1, the per-reading A varies much more widely, which shows that a single free coefficient cannot absorb the variation at all pressures.')}

{h1("Discussion")}
{p("The results show that the physics-based model, with two correction coefficients, describes the sensor well over most of its range. The fitted coefficients are of order one for the Knudsen term and about eleven for the bulk term, and they generalize to pressures not used in the fit. The large gap between the uncorrected theory and the calibrated model confirms that the corrections are necessary, and the poorer results of conditions 1, 2 and 4 show that both mechanisms need their own coefficient.", "first")}
{p("The concentration dependence of the coefficients is the main limitation. At 21 % the sensor behaves as if part of the driving force were missing: the measured current is lower than the logarithmic law predicts from the higher concentrations, so a single pair of coefficients predicts too low at 21 % and too high at 30–35 %. Possible causes are oxygen remaining behind the diffusion barrier when the pump does not reach the limiting-current plateau, a constant offset in the current measurement, or differences in the conditions under which each concentration was recorded. Further measurements would be needed to decide between them.")}
{p("The steps in the 80 % and 85 % series and the low 60 % series are most likely transcription or recording errors, and they account for a large share of the remaining error. Correcting them against the original notebook is the most direct way to improve the calibration. Two modelling choices should also be confirmed: the molecular weight is used as 32, following the notebook, whereas the SI value is 0.032 kg mol<sup>−1</sup>; changing it scales the Knudsen coefficient A by about 31.6 but leaves condition 3's predictions unchanged. An additional empirical correction of the predicted concentration was tested and reduced the fitted error, but increased the error on concentrations left out of the fit, so it was not adopted.")}

{h1("Conclusion")}
{p(f'This work developed and calibrated a physics-based inverse model that estimates oxygen concentration from the pressure and limiting current of a zirconia sensor. Introducing correction coefficients into the Bosanquet relation and optimizing them by Levenberg–Marquardt least squares reduced the prediction error from {f(th["RMSE"],1)} % to {f(ab3["RMSE"],2)} % O<sub>2</sub>, with A = {f(ab3["A"])} and B = {f(ab3["B"])}, and the coefficients generalize to unseen pressures. Optimizing both coefficients together proved clearly better than fixing either one or using a common factor, and the linear fit on the effective diffusion coefficient gave nearly the same result. The analysis also identified where the model and the data fall short, namely the low-concentration behaviour and a few suspect measurement series, which gives a clear direction for improving the calibration.', 'first')}

{h1("Future Work")}
{p("The most immediate step is to re-check the 60 %, 80 % and 85 % series and to repeat the 21 % measurements, verifying the pumping voltage and the zero-current reading, since these readings dominate the remaining error. The calibration should then be validated on independent sensor units, such as PST-18 and PST-20, and on measurements at other temperatures, to test whether A and B are properties of the microhole design or of each individual sensor. Including the heater temperature of every reading in the model, and studying the effect of altitude and pressure history, would extend the model towards field conditions. Finally, the calibration and prediction steps could be embedded in the sensor electronics, so that the concentration is computed directly from the current and pressure in real time.", "first")}

{h1("Appendix")}
{p("The calibration was implemented as an offline web application (Python, Flask and NumPy, with no external libraries or internet connection required), which can be run directly or from a Jupyter notebook. Its main features are:", "first")}
{ul(["loading any Excel or CSV measurement file and choosing which columns hold the voltage, resistance, pressure, concentration and optional temperature, with units and row filters;",
     "fitting all calibration conditions, with a detail page for each that lists every reading, the per-concentration errors and the optimizer steps;",
     "entering custom A and B values and evaluating them on the uploaded data;",
     "computing per-reading coefficients and exporting the original file with the new columns added, as Excel or CSV;",
     "interactive charts with any columns on the axes, and pages for comparing sensors and for analysing how A and B change with concentration."])}
{p("The source code, the measurement workbook and the scripts that produced the tables and figures of this report are available for review and reproducibility in the project folder (<code>app.py</code>, <code>upload_model.py</code> and <code>report/</code>).")}

<h1 class="un" id="refs">References</h1>
<ol class="refs">
<li>H. Dietz. Gas-diffusion-controlled solid-electrolyte oxygen sensors. <i>Solid State Ionics</i>, vol. 6, no. 2, pp. 175–183, 1982.</li>
<li>T. Usui, A. Asada, M. Nakazawa, and H. Osanai. Gas polarographic oxygen sensor using an oxygen/zirconia electrolyte. <i>Journal of the Electrochemical Society</i>, vol. 136, no. 2, pp. 534–542, 1989.</li>
<li>W. G. Pollard and R. D. Present. On gaseous self-diffusion in long capillary tubes. <i>Physical Review</i>, vol. 73, no. 7, pp. 762–774, 1948. doi:<a>10.1103/PhysRev.73.762</a>.</li>
<li>E. N. Fuller, P. D. Schettler, and J. C. Giddings. A new method for prediction of binary gas-phase diffusion coefficients. <i>Industrial &amp; Engineering Chemistry</i>, vol. 58, no. 5, pp. 18–27, 1966. doi:<a>10.1021/ie50677a007</a>.</li>
<li>K. Levenberg. A method for the solution of certain non-linear problems in least squares. <i>Quarterly of Applied Mathematics</i>, vol. 2, no. 2, pp. 164–168, 1944. doi:<a>10.1090/qam/10666</a>.</li>
<li>D. W. Marquardt. An algorithm for least-squares estimation of nonlinear parameters. <i>Journal of the Society for Industrial and Applied Mathematics</i>, vol. 11, no. 2, pp. 431–441, 1963. doi:<a>10.1137/0111030</a>.</li>
</ol>
"""

toc_json = json.dumps([{"lvl": l, "num": n, "title": t, "id": i} for l, n, t, i in TOC])

html = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{TITLE}</title>
<style>
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; background: #888; }}
body {{ font-family: "STIX Two Text", "Times New Roman", serif; font-size: 11.2pt; line-height: 1.42; color: #000; }}
math {{ font-family: "STIX Two Math", "STIX Two Text", serif; font-size: 1.04em; }}
#src {{ display: none; }}
.page {{ width: 210mm; height: 297mm; background: #fff; position: relative; overflow: hidden; margin: 0 auto 6mm; page-break-after: always; break-after: page; }}
.page .content {{ position: absolute; left: 30mm; right: 30mm; top: 32mm; bottom: 30mm; }}
.page .folio {{ position: absolute; bottom: 17mm; left: 0; right: 0; text-align: center; font-size: 10.5pt; }}
@media print {{ html, body {{ background: #fff; }} .page {{ margin: 0; }} .page:last-child {{ page-break-after: auto; break-after: auto; }} }}
p {{ margin: 0; text-align: justify; hyphens: auto; text-indent: 1.5em; }}
p.first, p.cont {{ text-indent: 0; }}
h1 {{ font-size: 15.5pt; margin: 8mm 0 4mm; font-weight: 700; }}
h1.un {{ margin-top: 0; }}
h1 .n, h2 .n {{ display: inline-block; min-width: 1.6em; }}
h2 {{ font-size: 12.2pt; margin: 6mm 0 2.5mm; font-weight: 700; }}
h3 {{ font-size: 11.2pt; margin: 4mm 0 2mm; }}
ul, ol {{ margin: 2.5mm 0 2.5mm; padding-left: 1.6em; }}
li {{ margin: 1.2mm 0; text-align: justify; }}
.eq {{ display: flex; align-items: center; margin: 3mm 0; }}
.eq math {{ flex: 1; }}
.eqn {{ width: 3em; text-align: right; }}
figure {{ margin: 4mm 0; text-align: center; }}
figure img {{ display: block; margin: 0 auto; }}
figcaption {{ font-size: 10.8pt; margin-top: 2mm; }}
.tbl {{ margin: 4mm 0; }}
.tbl .cap {{ text-align: center; font-size: 10.8pt; margin-bottom: 1.5mm; }}
.tbl table {{ margin: 0 auto; border-collapse: collapse; font-size: 10pt; border-top: 1.4px solid #000; border-bottom: 1.4px solid #000; }}
.tbl th {{ border-bottom: 0.8px solid #000; font-weight: 700; padding: 1.2mm 2.6mm; text-align: center; }}
.tbl td {{ padding: 0.55mm 2.6mm; text-align: center; }}
.tbl td:first-child, .tbl th:first-child {{ text-align: left; }}
.tbl.narrow table {{ min-width: 60%; }}
code {{ font-family: Menlo, monospace; font-size: 9.5pt; }}
a {{ color: #2aa1d9; text-decoration: none; }}
.refs li {{ margin-bottom: 3mm; }}
.sig {{ margin-top: 24mm; line-height: 1.5; }}
/* title page */
.title-page {{ text-align: center; }}
.title-page .t-small {{ font-weight: 700; font-size: 12.5pt; margin-top: 20mm; }}
.title-page .t-big {{ font-weight: 700; font-size: 19pt; line-height: 1.3; margin: 8mm 0 14mm; }}
.title-page .t-at {{ font-weight: 700; font-size: 12.5pt; margin-bottom: 9mm; }}
.title-page .t-lab {{ font-size: 11pt; line-height: 1.55; margin-bottom: 22mm; }}
.title-page .t-sub {{ font-weight: 700; font-size: 11pt; margin-bottom: 4mm; }}
.title-page .t-name {{ font-weight: 700; font-size: 14pt; margin-bottom: 1.5mm; }}
.title-page .t-inst {{ font-size: 10.5pt; line-height: 1.5; margin-bottom: 20mm; }}
.title-page .t-guide {{ font-weight: 700; font-size: 13pt; }}
/* contents */
.tocl {{ display: flex; align-items: baseline; margin: 0; }}
.tocl.l1 {{ font-weight: 700; margin-top: 5mm; color: #1a1aa6; }}
.tocl.l2 {{ padding-left: 1.6em; color: #1a1aa6; margin-top: 1mm; }}
.tocl .num {{ min-width: 1.6em; }} .tocl.l2 .num {{ min-width: 2.2em; }}
.tocl .dots {{ flex: 1; border-bottom: 1.6px dotted #666; margin: 0 2mm 1.2mm; }}
.tocl.l1 .dots {{ border: 0; }}
.tocl .pg {{ color: #000; min-width: 1.2em; text-align: right; }}
</style></head><body>
<div id="src">{front}<div class="page-src flow">{body}</div></div>
<div id="out"></div>
<script>
const TOC = {toc_json};
const out = document.getElementById("out");
let pageNo = 0;
function newPage(numbered) {{
  const pg = document.createElement("div"); pg.className = "page";
  const ct = document.createElement("div"); ct.className = "content"; pg.appendChild(ct);
  if (numbered) {{ const f = document.createElement("div"); f.className = "folio"; f.textContent = pageNo; pg.appendChild(f); }}
  out.appendChild(pg); return ct;
}}
const over = ct => ct.scrollHeight > ct.clientHeight + 1;
function splitP(el, ct) {{               // move words of a paragraph that do not fit to the next page
  const words = el.innerHTML.split(/(?<=\\s)/); let lo = 0, hi = words.length;
  while (lo < hi) {{ const mid = (lo + hi + 1) >> 1; el.innerHTML = words.slice(0, mid).join(""); if (over(ct)) hi = mid - 1; else lo = mid; }}
  el.innerHTML = words.slice(0, lo).join("");
  const rest = el.cloneNode(false); rest.innerHTML = words.slice(lo).join(""); rest.className = "cont"; return lo ? rest : null;
}}
function layout() {{
const srcPages = [...document.querySelectorAll("#src > .page-src")];
srcPages.forEach((sp, k) => {{
  if (k === 0) {{ newPage(false).appendChild(sp); return; }}
  pageNo++;
  let ct = newPage(true);
  const blocks = [...sp.children];
  for (let i = 0; i < blocks.length; i++) {{
    let b = blocks[i];
    ct.appendChild(b);
    if (!over(ct)) continue;
    ct.removeChild(b);
    // a heading must not be the last thing on a page
    const prev = ct.lastElementChild, carry = [];
    if (prev && /^H[123]$/.test(prev.tagName)) {{ ct.removeChild(prev); carry.push(prev); }}
    if (b.tagName === "P" && !carry.length) {{
      ct.appendChild(b); const rest = splitP(b, ct);
      if (rest === null) {{ ct.removeChild(b); pageNo++; ct = newPage(true); ct.appendChild(b); continue; }}
      pageNo++; ct = newPage(true); ct.appendChild(rest);
      while (over(ct)) {{ const r2 = splitP(rest, ct); pageNo++; ct = newPage(true); if (r2) ct.appendChild(r2); else break; }}
      continue;
    }}
    pageNo++; ct = newPage(true); carry.forEach(c => ct.appendChild(c)); ct.appendChild(b);
  }}
}});
const pageOf = id => {{ const el = document.getElementById(id); const pg = el.closest(".page"); return pg.querySelector(".folio")?.textContent || ""; }};
document.getElementById("toc").innerHTML = TOC.map(t => `<div class="tocl l${{t.lvl}}"><span class="num">${{t.num}}</span><span>${{t.title}}</span><span class="dots"></span><span class="pg">${{pageOf(t.id)}}</span></div>`).join("");
document.title = document.title;
window.LAYOUT_DONE = true;
}}
// wait for figures to load so their height is known before pages are filled
window.addEventListener("load", () => document.fonts.ready.then(layout));
</script></body></html>"""

open(os.path.join(HERE, "report.html"), "w").write(html)
chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=8000", "--run-all-compositor-stages-before-draw",
                f"--print-to-pdf={os.path.join(HERE, 'Ritvik_K_Internship_Report.pdf')}", "file://" + os.path.join(HERE, "report.html")],
               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
print("wrote report.html and Ritvik_K_Internship_Report.pdf")
