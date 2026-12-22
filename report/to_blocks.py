"""Turns the report content in report.html into blocks.json (headings, paragraphs, lists, tables, figures,
equations) so the Word version is built from exactly the same text as the PDF. Also trims the equation images."""
import json, os
from html.parser import HTMLParser
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
VOID = {"img", "br", "meta", "link", "hr", "input"}


class Node:
    def __init__(self, tag, attrs, parent=None):
        self.tag, self.attrs, self.parent, self.kids = tag, dict(attrs), parent, []
    cls = property(lambda s: s.attrs.get("class", "").split())


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.root = Node("root", []); self.cur = self.root
    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur); self.cur.kids.append(n)
        if tag not in VOID: self.cur = n
    def handle_endtag(self, tag):
        c = self.cur
        while c is not self.root and c.tag != tag: c = c.parent
        if c is not self.root: self.cur = c.parent
    def handle_data(self, d): self.cur.kids.append(d)


def find(n, pred):
    if isinstance(n, Node):
        if pred(n): return n
        for k in n.kids:
            r = find(k, pred)
            if r: return r


def runs(n, fmt=None):
    """Inline content -> [{t, b, i, sub, sup, code}]; whitespace collapsed like HTML."""
    fmt = fmt or {}; out = []
    for k in n.kids:
        if isinstance(k, str):
            t = " ".join(k.split()) if k.strip() else (" " if k else "")
            if k[:1].isspace() and t and not t.startswith(" "): t = " " + t
            if k[-1:].isspace() and t and not t.endswith(" "): t = t + " "
            if t: out.append({"t": t, **fmt})
        elif k.tag == "br": out.append({"br": True})
        elif k.tag == "math": continue
        else:
            f = dict(fmt)
            if k.tag in ("b", "strong", "th"): f["b"] = True
            if k.tag in ("i", "em"): f["i"] = True
            if k.tag == "sub": f["sub"] = True
            if k.tag == "sup": f["sup"] = True
            if k.tag == "code": f["code"] = True
            if k.tag == "a": f["link"] = True
            if k.tag == "span" and "n" in k.cls: f["num"] = True
            out += runs(k, f)
    # trim leading/trailing spaces of the whole paragraph
    while out and out[0].get("t", "x").strip() == "": out.pop(0)
    while out and out[-1].get("t", "x").strip() == "": out.pop()
    if out and "t" in out[0]: out[0]["t"] = out[0]["t"].lstrip()
    if out and "t" in out[-1]: out[-1]["t"] = out[-1]["t"].rstrip()
    return out


def trim(path, scale=3):
    im = Image.open(path).convert("RGB")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    box = ImageChops.difference(im, bg).getbbox()
    pad = 6
    box = (max(box[0] - pad, 0), max(box[1] - pad, 0), min(box[2] + pad, im.width), min(box[3] + pad, im.height))
    im = im.crop(box); im.save(path)
    return im.width / scale, im.height / scale          # CSS px at 96 dpi


html = open(os.path.join(HERE, "report.html"), encoding="utf-8").read()
t = Tree(); t.feed(html)
src = find(t.root, lambda n: n.attrs.get("id") == "src")
pages = [k for k in src.kids if isinstance(k, Node) and "page-src" in k.cls]
eqs = json.load(open(os.path.join(HERE, "eqs.json"))); eqi = 0
doc = []
for pi, pg in enumerate(pages):
    blocks = []
    if "title-page" in pg.cls:
        for k in pg.kids:
            if isinstance(k, Node): blocks.append({"type": "title", "cls": k.cls[0], "runs": runs(k)})
        doc.append({"kind": "title", "blocks": blocks}); continue
    for k in pg.kids:
        if not isinstance(k, Node): continue
        if k.tag in ("h1", "h2", "h3"):
            num = find(k, lambda n: n.tag == "span" and "n" in n.cls)
            title = "".join(r["t"] for r in runs(k) if not r.get("num"))
            blocks.append({"type": k.tag, "num": "".join(x for x in num.kids if isinstance(x, str)) if num else "", "text": title.strip(),
                           "numbered": "un" not in k.cls})
        elif k.tag == "p": blocks.append({"type": "p", "cls": k.cls, "runs": runs(k)})
        elif k.tag in ("ul", "ol"):
            blocks.append({"type": k.tag, "refs": "refs" in k.cls, "items": [runs(li) for li in k.kids if isinstance(li, Node) and li.tag == "li"]})
        elif k.tag == "div" and "eq" in k.cls:
            e = eqs[eqi]; eqi += 1; w, h = trim(os.path.join(HERE, e["file"]))
            num = find(k, lambda n: "eqn" in n.cls)
            blocks.append({"type": "eq", "file": e["file"], "w": w, "h": h, "num": "".join(x for x in num.kids if isinstance(x, str))})
        elif k.tag == "div" and "tbl" in k.cls:
            cap = find(k, lambda n: "cap" in n.cls); tb = find(k, lambda n: n.tag == "table")
            rows = []
            for sec in tb.kids:
                if not isinstance(sec, Node): continue
                for tr in sec.kids:
                    if isinstance(tr, Node) and tr.tag == "tr":
                        rows.append({"head": sec.tag == "thead", "cells": [runs(c) for c in tr.kids if isinstance(c, Node)]})
            blocks.append({"type": "table", "caption": runs(cap), "rows": rows, "narrow": "narrow" in k.cls})
        elif k.tag == "figure":
            img = find(k, lambda n: n.tag == "img"); cap = find(k, lambda n: n.tag == "figcaption")
            png = img.attrs["src"].replace(".svg", ".png")
            with Image.open(os.path.join(HERE, png)) as im: w, h = im.size
            blocks.append({"type": "fig", "file": png, "w": w, "h": h, "caption": runs(cap)})
        elif k.tag == "div" and "sig" in k.cls: blocks.append({"type": "sig", "runs": runs(k)})
        elif k.tag == "div" and k.attrs.get("id") == "toc": blocks.append({"type": "toc"})
        elif k.tag == "div": # flow container of the body
            pass
    if "flow" in pg.cls:
        # the body is one container: walk its children the same way
        pass
    doc.append({"kind": "flow" if "flow" in pg.cls else "page", "blocks": blocks})

# the body sits inside .page-src.flow; its children were handled above because they are direct children
json.dump(doc, open(os.path.join(HERE, "blocks.json"), "w"), indent=1, ensure_ascii=False)
print("pages:", len(doc), "| blocks per page:", [len(d["blocks"]) for d in doc], "| equations:", eqi)
