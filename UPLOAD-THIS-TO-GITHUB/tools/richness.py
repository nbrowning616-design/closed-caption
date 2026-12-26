#!/usr/bin/env python3
"""qa/richness.csv + qa/richness/sheet_<n>.jpg — a visual-richness score per cartoon (OpenCV)."""
import csv, json, os, sys
import cv2, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cards = json.load(open(os.path.join(ROOT, 'cards.json')))
os.makedirs(os.path.join(ROOT, 'qa', 'richness'), exist_ok=True)

def measure(path):
    img = cv2.imread(path)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    s = 720.0 / max(h, w)
    g = cv2.resize(g, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    h, w = g.shape
    area = h * w
    ink = g < 90                                   # dark pixels
    coverage = ink.mean()
    edges = cv2.Canny(g, 60, 160)
    edge_density = (edges > 0).mean()
    n, _, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
    comps = int((stats[1:, cv2.CC_STAT_AREA] >= 25).sum()) if n > 1 else 0
    mid = ((g >= 90) & (g <= 200)).mean()          # wash / shading tones
    ys, xs = np.where(ink | (edges > 0))
    if len(xs):
        frame = ((xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1)) / area
    else:
        frame = 0.0
    return dict(coverage=coverage, edge=edge_density, comps=comps, mid=mid, frame=frame)

rows = []
for c in cards:
    m = measure(os.path.join(ROOT, 'public', 'images', c['image']))
    m['id'] = c['id']; m['image'] = c['image']
    rows.append(m)

def norm(key, lo_pct=5, hi_pct=95, log=False):
    v = np.array([r[key] for r in rows], dtype=float)
    if log: v = np.log1p(v)
    lo, hi = np.percentile(v, lo_pct), np.percentile(v, hi_pct)
    return np.clip((v - lo) / max(hi - lo, 1e-9), 0, 1)

parts = [norm('coverage'), norm('edge'), norm('comps', log=True), norm('mid'), norm('frame', 1, 60)]
score = np.mean(parts, axis=0)
for r, sc in zip(rows, score): r['score'] = float(sc)

with open(os.path.join(ROOT, 'qa', 'richness.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['id', 'score', 'components', 'coverage', 'edge', 'mid', 'frame'])
    for r in sorted(rows, key=lambda r: r['score']):
        w.writerow([r['id'], f"{r['score']:.3f}", r['comps'], f"{r['coverage']:.3f}", f"{r['edge']:.3f}", f"{r['mid']:.3f}", f"{r['frame']:.3f}"])

# contact sheets: 20 per sheet, 5 x 4, tiles 260 px tall
order = sorted(rows, key=lambda r: r['score'])
TH, COLS, PER = 260, 5, 20
for n, start in enumerate(range(0, len(order), PER), 1):
    tiles = []
    for r in order[start:start + PER]:
        img = cv2.imread(os.path.join(ROOT, 'public', 'images', r['image']))
        h, w = img.shape[:2]
        t = cv2.resize(img, (int(w * TH / h), TH), interpolation=cv2.INTER_AREA)
        canvas = np.full((TH + 26, max(int(720 * TH / 1080), t.shape[1]) if False else TH, 3), 255, np.uint8)
        # fit into TH x TH box, keep aspect
        sc = min(TH / h, TH / w); t = cv2.resize(img, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)
        canvas = np.full((TH + 26, TH, 3), 255, np.uint8)
        y0 = (TH - t.shape[0]) // 2; x0 = (TH - t.shape[1]) // 2
        canvas[y0:y0 + t.shape[0], x0:x0 + t.shape[1]] = t
        cv2.putText(canvas, f"{r['id']}  {r['score']:.2f}", (4, TH + 19), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 200), 2)
        tiles.append(canvas)
    while len(tiles) < PER: tiles.append(np.full((TH + 26, TH, 3), 255, np.uint8))
    grid = np.vstack([np.hstack(tiles[i:i + COLS]) for i in range(0, PER, COLS)])
    cv2.imwrite(os.path.join(ROOT, 'qa', 'richness', f'sheet_{n}.jpg'), grid, [cv2.IMWRITE_JPEG_QUALITY, 88])
print('sheets:', n, 'cards:', len(rows))
