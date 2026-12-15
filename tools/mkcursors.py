#!/usr/bin/env python3
"""NAVA cursor set (2026-12-14, prompt 02 spec): 24x24, hotspot on the tip / exact centre, 2 px edge, no blur.
Night: dark body, amber edge, faint dark halo. Paper: cream body, dark-brown edge, faint light halo.
Hands are drawn as a union of capsules: halo (widest, 25 %), edge colour, then body on top.
Writes cursors/*.svg (night) and cursors/paper/*.svg.  Hotspots are listed in css/refine.css."""
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
THEMES = {"": dict(edge="#F5A524", body="#17120E", halo="#000000", grey="#9A948C", dot="#F5A524"),
          "paper/": dict(edge="#4A2C14", body="#FFF6E6", halo="#FFFFFF", grey="#7D776F", dot="#C2600E")}
def svg(inner): return f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">{inner}</svg>\n'
def path(d, c, fill=True):
    # halo 1 px outside the 2 px edge (stroke 4 = 2 px each side, halo 6 at 25 %)
    f = c["body"] if fill else "none"
    return (f'<path d="{d}" fill="none" stroke="{c["halo"]}" stroke-opacity=".25" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>'
            f'<path d="{d}" fill="{f}" stroke="{c["edge"]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')
def hand(caps, rects, c):
    """caps: [(x1,y1,x2,y2,w)] core widths; rects: [(x,y,w,h,r)]. Edge 1.6 px each side, halo +1 px."""
    out = []
    for layer, grow, col, op in (("halo", 2.6 * 2, c["halo"], ".25"), ("edge", 1.6 * 2, c["edge"], "1"), ("body", 0, c["body"], "1")):
        g = [f'<line x1="{a}" y1="{b}" x2="{x}" y2="{y}" stroke-width="{w + grow:.2f}"/>' for a, b, x, y, w in caps]
        g += [f'<rect x="{x - grow / 2:.2f}" y="{y - grow / 2:.2f}" width="{w + grow:.2f}" height="{h + grow:.2f}" rx="{r + grow / 2:.2f}" stroke="none"/>' for x, y, w, h, r in rects]
        out.append(f'<g stroke="{col}" fill="{col}" stroke-linecap="round" opacity="{op}">' + "".join(g) + "</g>")
    return "".join(out)
POINT_CAPS = [(8.2, 3.6, 8.2, 13, 2.2), (11.4, 9.6, 11.4, 13, 2.2), (14.4, 10.2, 14.4, 13.5, 2.2), (17.2, 11.2, 17.2, 14.5, 2.0), (5.4, 13.8, 7.8, 17.2, 2.2)]
POINT_RECT = [(7.1, 12, 11.2, 8.6, 3.6)]
def build(c):
    s = {}
    s["default"] = svg(path("M2 2 L2 18.4 L6.2 14.6 L9.1 20.8 L11.9 19.6 L9.1 13.5 L14.8 13.3 Z", c))
    s["pointer"] = svg(hand(POINT_CAPS, POINT_RECT, c))
    s["link"] = svg(hand(POINT_CAPS, POINT_RECT, c) + f'<circle cx="20.6" cy="20.6" r="2.6" fill="{c["halo"]}" opacity=".25"/><circle cx="20.6" cy="20.6" r="1.8" fill="{c["dot"]}"/>')
    ib = "M8.5 3 C10.5 3 12 3.6 12 5 C12 3.6 13.5 3 15.5 3 M12 5 V19 M8.5 21 C10.5 21 12 20.4 12 19 C12 20.4 13.5 21 15.5 21 M10 12 H14"
    s["text"] = svg(f'<path d="{ib}" fill="none" stroke="{c["halo"]}" stroke-opacity=".25" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
                    f'<path d="{ib}" fill="none" stroke="{c["body"]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
                    f'<path d="{ib}" fill="none" stroke="{c["edge"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')
    s["grab"] = svg(hand([(7.6, 8, 7.6, 13, 2.2), (10.8, 5.6, 10.8, 12, 2.2), (14, 5.6, 14, 12, 2.2), (17, 7.4, 17, 13, 2.0), (4.4, 12.6, 7.4, 16.4, 2.2)], [(6.5, 11, 12, 9.4, 4)], c))
    s["grabbing"] = svg(hand([(7.8, 10.6, 7.8, 13, 2.2), (10.9, 9.8, 10.9, 12.5, 2.2), (14, 9.8, 14, 12.5, 2.2), (16.9, 10.6, 16.9, 13, 2.0), (6.2, 14.4, 8.6, 15.6, 2.2)], [(6.6, 11.2, 11.8, 8.8, 4)], c))
    dots = "".join(f'<circle cx="{12 + 6.5 * x:.2f}" cy="{12 + 6.5 * y:.2f}" r="2.9" fill="{c["halo"]}" opacity=".25"/><circle cx="{12 + 6.5 * x:.2f}" cy="{12 + 6.5 * y:.2f}" r="2" fill="{c["dot"]}" opacity="{o}"/>'
                   for (x, y), o in zip([(0, -1), (0.866, -0.5), (0.866, 0.5), (0, 1), (-0.866, 0.5), (-0.866, -0.5)], ["1", ".85", ".7", ".55", ".42", ".3"]))
    s["progress"] = svg(dots)
    s["wait"] = svg(path("M6.5 3 H17.5 C17.5 8 13 9.6 13 12 C13 14.4 17.5 16 17.5 21 H6.5 C6.5 16 11 14.4 11 12 C11 9.6 6.5 8 6.5 3 Z", c)
                    + f'<path d="M9 19.4 H15 C14.6 17.6 13.4 16.8 12 16.4 C10.6 16.8 9.4 17.6 9 19.4 Z" fill="{c["dot"]}" opacity=".8"/>')
    g = dict(c, edge=c["grey"])
    s["disabled"] = svg(f'<circle cx="12" cy="12" r="8" fill="none" stroke="{c["halo"]}" stroke-opacity=".25" stroke-width="5"/>'
                        f'<circle cx="12" cy="12" r="8" fill="none" stroke="{g["edge"]}" stroke-width="2"/>'
                        f'<path d="M6.4 17.6 L17.6 6.4" stroke="{c["halo"]}" stroke-opacity=".25" stroke-width="5" stroke-linecap="round"/>'
                        f'<path d="M6.4 17.6 L17.6 6.4" stroke="{g["edge"]}" stroke-width="2" stroke-linecap="round"/>')
    return s
for sub, c in THEMES.items():
    os.makedirs(os.path.join(ROOT, "cursors", sub), exist_ok=True)
    for name, data in build(c).items():
        open(os.path.join(ROOT, "cursors", sub, name + ".svg"), "w").write(data)
print("ok")
