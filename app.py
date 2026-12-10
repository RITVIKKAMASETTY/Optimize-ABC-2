"""Zirconia O2 sensor: upload an Excel/CSV, choose columns and filters, fit A and B four ways.

Run:  python app.py      (or from Jupyter: run.ipynb), then open http://127.0.0.1:5050
"""
import os
import xml.etree.ElementTree as ET
import zipfile

import numpy as np
from flask import Flask, Response, jsonify, render_template, request

import upload_model as um

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "5050"))

app = Flask(__name__, static_folder="static", template_folder="templates")
UPLOAD = {}     # the file currently loaded (one user, local app)


@app.get("/")
def page():
    return render_template("fit.html")


@app.get("/condition/<key>")
def condition_page(key):
    return render_template("detail.html")


@app.get("/api/state")
def api_state():
    """What is loaded right now, so a page can be reloaded (or reached with Back) without losing results."""
    if "names" not in UPLOAD:
        return jsonify({"table": None, "result": None})
    return jsonify({"table": _table_info(), "result": UPLOAD.get("result")})


def _table_info():
    names, body = um.table(UPLOAD["rows"], UPLOAD["header_row"])
    UPLOAD["names"], UPLOAD["body"] = names, body
    numeric = [int(sum(bool(np.isfinite(um.to_float(r[i]))) for r in body)) for i in range(len(names))]
    return {"filename": UPLOAD["filename"], "sheets": UPLOAD["sheets"], "sheet": UPLOAD["sheet"],
            "header_row": UPLOAD["header_row"], "columns": names, "n_rows": len(body), "numeric": numeric,
            "preview": [[None if v is None else (v if isinstance(v, str) else float(v)) for v in r] for r in body[:8]],
            "ops": list(um.OPS), "constants": um.DEFAULT_CONSTANTS}


@app.post("/api/upload")
def api_upload():
    """New file (multipart 'file'), or re-read the current one with another sheet / header row (JSON)."""
    try:
        if "file" in request.files:
            f = request.files["file"]
            UPLOAD.clear()
            UPLOAD.update(filename=f.filename, data=f.read(), header_row=1)
            sheet = None
        else:
            if not UPLOAD:
                raise ValueError("Upload a file first.")
            body = request.get_json(silent=True) or {}
            sheet = body.get("sheet") or UPLOAD.get("sheet")
            UPLOAD["header_row"] = max(1, int(body.get("header_row", UPLOAD["header_row"])))
        loaded = um.load_file(UPLOAD["filename"], UPLOAD["data"], sheet)
        UPLOAD.update(rows=loaded["rows"], sheets=loaded["sheets"], sheet=loaded["sheet"])
        return jsonify(_table_info())
    except (ValueError, KeyError, IndexError, zipfile.BadZipFile, ET.ParseError) as exc:
        return jsonify({"error": str(exc) or "Could not read this file."}), 400


@app.post("/api/fit")
def api_fit():
    body = request.get_json(silent=True) or {}
    try:
        if "names" not in UPLOAD:
            raise ValueError("Upload a file first.")
        res = um.run(UPLOAD["names"], UPLOAD["body"], body.get("mapping", {}), body.get("filters", []),
                     body.get("units", {}), body.get("constants", {}))
    except (ValueError, KeyError, np.linalg.LinAlgError, OverflowError) as exc:
        return jsonify({"error": str(exc)}), 400
    res["filename"] = UPLOAD["filename"]
    UPLOAD["result"] = res
    return jsonify(res)


@app.post("/api/evaluate")
def api_evaluate():
    """Your own A and B applied to every fitted row: predictions, errors and the same statistics."""
    body = request.get_json(silent=True) or {}
    res = UPLOAD.get("result")
    if not res:
        return jsonify({"error": "Run the optimization first."}), 400
    try:
        A, B = float(body["A"]), float(body["B"])
        if not (np.isfinite(A) and np.isfinite(B)) or A < 0 or B < 0 or A + B == 0:
            raise ValueError
    except (KeyError, ValueError, TypeError):
        return jsonify({"error": "Enter A and B as numbers ≥ 0 (not both 0)."}), 400
    return jsonify(um.evaluate(res, A, B))


def _row_ab(body):
    """Per-row values. method = minchange / scale (from one chosen global A, B) or all (every condition at once).
    Uses the same columns, units, filter and constants as the fit. Returns the added columns [{name, values, global}]."""
    res = UPLOAD.get("result")
    if not res:
        raise ValueError("Run the optimization first.")
    method = body.get("method") if body.get("method") in ("scale", "all") else "minchange"
    d = um.prepare(UPLOAD["names"], UPLOAD["body"], res["mapping"], res["filters"], res["units"], res["constants"])
    if method == "all":
        return res, None, method, d, um.row_all(d, res["constants"], res["models"]), None
    model = next((m for m in res["models"] if m["key"] == body.get("model", "AB")), None)
    if model is None:
        raise ValueError("Unknown model.")
    if model["key"] in ("A_only", "B_only", "K"):        # keep the condition's own rule: one factor fixed / A = B
        o = um.row_fixed(d, res["constants"], model["key"])
        o["fixed"] = {"A_only": "B", "B_only": "A", "K": "AeqB"}[model["key"]]
    else:
        o = um.row_ab(d, res["constants"], model["A"], model["B"], method)
        o["fixed"] = None
    cols = [{"name": "A_row", "values": o["A_row"], "global": model["A"]}, {"name": "B_row", "values": o["B_row"], "global": model["B"]}]
    return res, model, method, d, cols, o


def _stats(v):
    return {"mean": float(np.mean(v)), "min": float(np.min(v)), "max": float(np.max(v)), "std": float(np.std(v))}


@app.post("/api/rowab")
def api_rowab():
    body = request.get_json(silent=True) or {}
    try:
        res, model, method, d, cols, o = _row_ab(body)
    except (ValueError, KeyError) as exc:
        return jsonify({"error": str(exc)}), 400
    common = {"method": method, "n": int(len(d["C"])), "n_total": len(UPLOAD["body"]),
              "row": (d["row"] + 1).tolist(), "P_kPa": (d["P"] / 1e3).tolist(), "C": d["C"].tolist()}
    if method == "all":
        return jsonify({**common, "max_check_error": max(c["check"] for c in cols),
                        "columns": [{"name": c["name"], "cond": c["cond"], "global": c["global"], "stats": _stats(c["values"]),
                                     "nonpos": c["nonpos"], "check": c["check"], "values": c["values"].tolist()} for c in cols]})
    return jsonify({**common, "model": model["label"], "model_key": model["key"], "fixed": o["fixed"], "nonpos": o.get("nonpos", 0), "A": model["A"], "B": model["B"],
                    "fallback": int(o["fallback"].sum()), "max_check_error": o["max_check_error"],
                    "A_stats": _stats(o["A_row"]), "B_stats": _stats(o["B_row"]),
                    "A_row": o["A_row"].tolist(), "B_row": o["B_row"].tolist(), "knudsen_share": o["knudsen_share"].tolist()})


def _file_rows(d, cols):
    return um.file_with_cols(UPLOAD["rows"], UPLOAD["header_row"], d["row"], [(c["name"], c["values"]) for c in cols])


@app.post("/api/rowab/table")
def api_rowab_table():
    """The same table as the Excel download (all columns + the per-row columns), for viewing in the page."""
    body = request.get_json(silent=True) or {}
    try:
        res, model, method, d, cols, o = _row_ab(body)
    except (ValueError, KeyError) as exc:
        return jsonify({"error": str(exc)}), 400
    rows = _file_rows(d, cols)
    h = max(1, int(UPLOAD["header_row"]))
    clean = lambda v: None if v is None or v == "" else (float(v) if isinstance(v, (int, float, np.floating, np.integer)) else str(v))
    header = [("" if v is None else str(v)) or f"Column {i + 1}" for i, v in enumerate(rows[h - 1])]
    data = [[i + 1] + [clean(v) for v in r] for i, r in enumerate(rows) if i >= h and any(x not in (None, "") for x in r)]
    return jsonify({"columns": ["Excel row"] + header, "rows": data, "method": method,
                    "added": [{"name": c["name"], "global": c["global"]} for c in cols]})


@app.get("/api/rowab/download")
def api_rowab_download():
    try:
        res, model, method, d, cols, o = _row_ab(request.args)
    except (ValueError, KeyError) as exc:
        return jsonify({"error": str(exc)}), 400
    rows = _file_rows(d, cols)
    base = os.path.splitext(UPLOAD["filename"])[0] + ("_row_AB_all_conditions" if method == "all" else "_row_AB")
    if request.args.get("fmt") == "csv":
        import csv, io
        buf = io.StringIO()
        csv.writer(buf).writerows([["" if v is None else v for v in r] for r in rows])
        return Response(buf.getvalue(), mimetype="text/csv",
                        headers={"Content-Disposition": f'attachment; filename="{base}.csv"'})
    data = um.write_xlsx(rows, UPLOAD.get("sheet") or "Data")
    return Response(data, mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="{base}.xlsx"'})


@app.post("/api/predict")
def api_predict():
    body = request.get_json(silent=True) or {}
    res = UPLOAD.get("result")
    if not res:
        return jsonify({"error": "Run the optimization first."}), 400
    try:
        V, R, P = float(body["V"]), float(body["R"]), float(body["P"])
        T = float(body["T"]) if res["uses_T_column"] else None
        if R == 0 or P <= 0:
            raise ValueError
    except (KeyError, ValueError, TypeError):
        return jsonify({"error": "Enter voltage, resistance (not 0) and pressure (> 0)" +
                                 (" and temperature" if res["uses_T_column"] else "")}), 400
    out = [{"key": m["key"], "label": m["label"],
            "C": um.predict(V, R, P, T, m["A"], m["B"], res["units"], res["constants"])["C"]} for m in res["models"]]
    r0 = um.predict(V, R, P, T, 1.0, 1.0, res["units"], res["constants"])
    return jsonify({"models": out, "I_uA": r0["I_uA"], "P_kPa": r0["P_kPa"], "T_K": r0["T_K"]})


if __name__ == "__main__":
    print(f"Open http://{HOST}:{PORT}")
    app.run(host=HOST, port=PORT, debug=False)
