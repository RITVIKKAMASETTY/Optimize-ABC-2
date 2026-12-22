"""Numbers and figures for the internship report, computed from zirconia_sensor_complete_experimental_data.xlsx."""
import json, re, sys, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import upload_model as u

f = u.load_file("a.xlsx", open(os.path.join(os.path.dirname(HERE), "zirconia_sensor_complete_experimental_data.xlsx"), "rb").read())
names, body = u.table(f["rows"], 1)
lv = np.array([float(re.search(r"(\d+)%", x).group(1)) for x in names[1:]])
M = np.array([[u.to_float(v) for v in r] for r in body])
Pm = M[:, 0]                                    # mbar
I_all = (M[:, 1:] * 1e-6).ravel(); P_all = np.repeat(Pm * 100, len(lv)); C_all = np.tile(lv, len(Pm)); R_all = np.repeat(np.arange(len(Pm)), len(lv))
bad = (C_all == 60) | ((C_all == 95) & (R_all < 3))
keep = ~bad
c = u.with_area(u.DEFAULT_CONSTANTS)
I, P, C, R = I_all[keep], P_all[keep], C_all[keep], R_all[keep]
T = np.full(len(C), 823.0)
d = {"I": I, "P": P, "T": T, "C": C, "row": np.arange(len(C))}
models = u.fit_all(d, c)
rm = lambda e: float(np.sqrt(np.mean(e ** 2)))

def fit_key(key, Ix, Px, Tx, Cx):
    if key == "theory": return 1.0, 1.0
    if key == "note": return u.fit_notebook(Ix, Px, Tx, Cx, c)
    if key == "avg":
        v = [fit_key(k, Ix, Px, Tx, Cx) for k in ("A_only", "B_only", "AB", "K")]
        return float(np.mean([a for a, _ in v])), float(np.mean([b for _, b in v]))
    A, B, *_ = u.fit_condition(key, Ix, Px, Tx, Cx, c); return A, B

out = {"n_all": int(len(C_all)), "n_used": int(keep.sum()), "n_pressures": int(len(Pm)), "P_range": [float(Pm.min()), float(Pm.max())],
       "levels": lv.tolist(), "I_range_uA": [float(np.nanmin(M[:, 1:])), float(np.nanmax(M[:, 1:]))], "models": []}
for m in models:
    lo = np.zeros(len(C))
    for r in np.unique(R):
        te = R == r; A, B = fit_key(m["key"], I[~te], P[~te], T[~te], C[~te]); lo[te] = u.conc(I[te], P[te], T[te], A, B, c) - C[te]
    mt = m["metrics"]
    out["models"].append({"key": m["key"], "label": m["label"], "A": m["A"], "B": m["B"], "RMSE": mt["RMSE"], "MAE": mt["MAE"], "MaxAE": mt["MaxAE"],
                          "R2": mt["R2"], "Bias": mt["Bias"], "LOPO": rm(lo), "iters": m["iterations"]})
MD = {m["key"]: m for m in models}
# per concentration: notebook fit and condition 3
out["per_level"] = []
for L in lv:
    k = (C_all == L) & ~((C_all == 95) & (R_all < 3))
    Ix, Px, Cx = I_all[k], P_all[k], C_all[k]; Tx = np.full(len(Cx), 823.0)
    An, Bn = u.fit_notebook(Ix, Px, Tx, Cx, c); A3, B3, *_ = u.fit_condition("AB", Ix, Px, Tx, Cx, c)
    e = lambda a, b: rm(u.conc(Ix, Px, Tx, a, b, c) - Cx)
    out["per_level"].append({"C": float(L), "n": int(k.sum()), "A_note": An, "B_note": Bn, "err_note": e(An, Bn), "A3": A3, "B3": B3, "err3": e(A3, B3),
                             "flag": bool(L in (60, 80, 85))})
# error share per level and subset fits (condition 3)
pred3 = u.conc(I, P, T, MD["AB"]["A"], MD["AB"]["B"], c)
sse = {float(L): float(np.sum((pred3 - C)[C == L] ** 2)) for L in np.unique(C)}; tot = sum(sse.values())
out["share"] = {k: v / tot * 100 for k, v in sse.items()}
out["bias3"] = {float(L): float(np.mean((pred3 - C)[C == L])) for L in np.unique(C)}
subs = []
for tag, kk in (("All 348 readings", C > 0), ("Without 80 % and 85 %", (C != 80) & (C != 85)), ("Without 21 %", C != 21),
                ("Without 21 %, 80 % and 85 %", (C != 21) & (C != 80) & (C != 85)), ("40–75 % only", (C >= 40) & (C <= 75))):
    A, B, *_ = u.fit_condition("AB", I[kk], P[kk], T[kk], C[kk], c); subs.append({"tag": tag, "n": int(kk.sum()), "A": A, "B": B,
        "RMSE": rm(u.conc(I[kk], P[kk], T[kk], A, B, c) - C[kk])})
out["subsets"] = subs
# without the 1/P pressure term (shows it is required)
bulk = u.bulk_D; u.bulk_D = lambda T_, P_, c_: c_["D0"] * (T_ / 273.0) ** c_["alpha"] * np.ones_like(P_)
A0, B0, *_ = u.fit_condition("AB", I, P, T, C, c); out["no_pressure_RMSE"] = rm(u.conc(I, P, T, A0, B0, c) - C); u.bulk_D = bulk
# all 378 readings (with the suspect ones)
Ta = np.full(len(C_all), 823.0); A, B, *_ = u.fit_condition("AB", I_all, P_all, Ta, C_all, c)
out["all378"] = {"A": A, "B": B, "RMSE": rm(u.conc(I_all, P_all, Ta, A, B, c) - C_all)}
# per-row coefficients (condition 3, smallest change)
o = u.row_ab(d, c, MD["AB"]["A"], MD["AB"]["B"], "minchange")
out["rowab"] = {"A": [float(o["A_row"].min()), float(o["A_row"].max())], "B": [float(o["B_row"].min()), float(o["B_row"].max())], "check": o["max_check_error"]}
ra = u.row_all(d, c, models); out["rowall"] = [{"name": x["name"], "min": float(x["values"].min()), "max": float(x["values"].max()), "nonpos": x["nonpos"]} for x in ra]
out["consts"] = {"invDk": float(1 / u.knudsen_D(823.0, c)), "invDb_per_mbar": float(1 / u.bulk_D(823.0, 100.0, c)),
                 "K": float(4 * u.F_CONST * c["S"] / (u.R_CONST * 823 * c["L"]) * 1e8), "S": c["S"]}
json.dump(out, open(os.path.join(HERE, "results.json"), "w"), indent=1)

# ---------------- figures ----------------
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
plt.rcParams.update({"font.family": "serif", "font.serif": ["STIXGeneral"], "mathtext.fontset": "stix", "font.size": 9.5,
                     "axes.facecolor": "#eaeaf2", "axes.edgecolor": "white", "axes.grid": True, "grid.color": "white", "grid.linewidth": 0.9,
                     "axes.axisbelow": True, "xtick.color": "#333", "ytick.color": "#333", "axes.titlesize": 9.5, "figure.dpi": 200,
                     "axes.spines.top": False, "axes.spines.right": False, "legend.fontsize": 7.5, "legend.frameon": False})
cm = plt.get_cmap("viridis")
def save(fig, name):
    fig.tight_layout(); fig.savefig(os.path.join(HERE, name), format="svg"); fig.savefig(os.path.join(HERE, name.replace(".svg", ".png")), dpi=220); plt.close(fig)

fig, ax = plt.subplots(figsize=(6.6, 3.2))
for j, L in enumerate(lv):
    ax.plot(Pm, M[:, j + 1], "-o", ms=2.4, lw=1, color=cm(j / (len(lv) - 1)), label=f"{L:g} %", alpha=0.55 if L == 60 else 1)
ax.set_xlabel("Pressure (mbar)"); ax.set_ylabel("Sensor current (µA)"); ax.set_title("Measured sensor current at each O$_2$ concentration")
ax.legend(ncol=2, loc="upper left", bbox_to_anchor=(1.0, 1.02)); save(fig, "fig1_current.svg")

fig, ax = plt.subplots(figsize=(6.6, 3.0))
th = u.conc(I, P, T, 1, 1, c)
ax.plot([10, 100], [10, 100], "--", color="#555", lw=1)
ax.scatter(C - 0.8, th, s=5, color="#8c8c8c", label="Theory (A = B = 1)")
ax.scatter(C + 0.8, pred3, s=5, color="#1f4e9c", label="Optimized A, B (condition 3)")
ax.set_xlabel("Known O$_2$ concentration (%)"); ax.set_ylabel("Predicted O$_2$ (%)"); ax.set_title("Predicted vs known concentration (348 readings)")
ax.set_xlim(15, 100); ax.set_ylim(0, 105); ax.legend(loc="upper left"); save(fig, "fig2_parity.svg")

fig, axs = plt.subplots(1, 2, figsize=(6.6, 2.7))
pl = out["per_level"]; xs = [p["C"] for p in pl]
for ax, k, lab in ((axs[0], "A", "A"), (axs[1], "B", "B")):
    ax.plot(xs, [p[k + "_note"] for p in pl], "-o", ms=3, lw=1.2, color="#1f4e9c", label="Notebook fit")
    ax.plot(xs, [p[k + "3"] for p in pl], "--s", ms=3, lw=1, color="#c0504d", label="Condition 3")
    for p in pl:
        if p["flag"]: ax.axvline(p["C"], color="#c0504d", alpha=0.12, lw=6)
    ax.set_xlabel("O$_2$ concentration (%)"); ax.set_ylabel(lab); ax.set_title(f"{lab} fitted on each concentration separately")
axs[0].legend(loc="upper left"); save(fig, "fig3_ab_levels.svg")

fig, ax = plt.subplots(figsize=(6.6, 2.6))
ks = sorted(out["bias3"]); ax.bar([str(int(k)) for k in ks], [out["bias3"][k] for k in ks], color=["#c0504d" if out["bias3"][k] < 0 else "#1f4e9c" for k in ks])
ax.axhline(0, color="#333", lw=0.8); ax.set_xlabel("Known O$_2$ concentration (%)"); ax.set_ylabel("Mean error (% O$_2$)")
ax.set_title("Mean prediction error per concentration, condition 3 (predicted − known)"); save(fig, "fig4_bias.svg")
print(json.dumps({k: out[k] for k in ("n_used", "no_pressure_RMSE", "all378", "rowab", "consts")}, indent=1))
for m in out["models"]: print(m["key"], round(m["A"], 4), round(m["B"], 4), "RMSE", round(m["RMSE"], 3), "LOPO", round(m["LOPO"], 3), "R2", round(m["R2"], 4))
