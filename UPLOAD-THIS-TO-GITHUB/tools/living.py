#!/usr/bin/env python3
"""Living-cartoon depth-mask pipeline (BRIEF.md section 5).

For every card in cards.json:
  rembg (u2net) -> subject mask -> gate -> background inpaint + feathered mask.

Outputs (accepted cards only):
  public/living/card_<id>_bg.<hash8>.jpg   Telea inpaint of the dilated subject region, full res, q82
  public/living/card_<id>_m.<hash8>.png    grayscale mask, 1/4 resolution, 3 px Gaussian feather
  public/living/index.json                 { "<id>": {bg, m, cx, cy, cover}, ... }  (bg/m are the hashed file names)

Asset immutability (REVIEW2_ENG 7 / RULINGS_R2 S9): the server serves /living and /images with a one-year immutable
cache, so a file name is never reused for different bytes. <hash8> is the first 8 hex digits of the SHA-256 of the file's
bytes; a regenerated layer gets a new name and index.json points at it, while the old file stays until it is removed on
purpose (a phone that cached it is unaffected either way). deck.js reads the names from index.json at start-up. The same
rule holds for /images: a redrawn cartoon is a new file name in cards.json, never an overwrite of card_<id>.jpg.
tools/living_rehash.py renames pre-hash assets in place (one-off migration; idempotent).

Gate (reject reasons):
  cover_low     coverage < 4 % of frame
  cover_high    coverage > 45 % of frame
  components    > 3 connected components (each >= 0.5 % of frame) after open+close
                (kernel ~1 % of width); BRIEF said 2, loosened to 3 after the rejected-sheet
                review showed 3-figure subject groups being discarded
  edges         mask touches 3 or more frame edges
  tiny          largest component's bounding box < 8 % of frame height
  empty         rembg found nothing

Usage:  python3 tools/living.py [--force] [--ids 113,1000] [--limit N]
Idempotent: cards already present in index.json (or already rejected in the
rejects sidecar) are skipped unless --force.
"""
import argparse
import hashlib
import io
import json
import os
import sys
import time

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = os.path.join(ROOT, "cards.json")
IMAGES = os.path.join(ROOT, "public", "images")
OUT = os.path.join(ROOT, "public", "living")
INDEX = os.path.join(OUT, "index.json")
REJECTS = os.path.join(OUT, "rejects.json")   # sidecar: id -> reason (for sheets + idempotence)

COVER_MIN, COVER_MAX = 0.04, 0.45
MAX_COMPONENTS = 3   # loosened from 2 after review: 3-figure groups were being thrown away
MAX_EDGES_TOUCHED = 2
MIN_BBOX_H = 0.08
MASK_THRESH = 128


def load_json(path, default):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return default


def save_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=1, sort_keys=True)
    os.replace(tmp, path)


def hash8(path):
    """First 8 hex digits of the SHA-256 of a file's bytes (the immutable-name suffix)."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:8]


def hashed_name(tmp_path, stem, ext):
    """Rename a freshly written file to <stem>.<hash8><ext>; return the final basename."""
    final = os.path.join(OUT, f"{stem}.{hash8(tmp_path)}{ext}")
    os.replace(tmp_path, final)
    return os.path.basename(final)


def remove_named(entry):
    """Delete the files an index entry names (an old rendering being replaced or rejected)."""
    for key in ("bg", "m"):
        name = entry.get(key) if isinstance(entry, dict) else None
        if name:
            p = os.path.join(OUT, os.path.basename(name))
            if os.path.exists(p):
                os.remove(p)


def odd(n):
    n = max(3, int(round(n)))
    return n if n % 2 else n + 1


def gate(mask_u8):
    """Return (ok, reason, info). mask_u8 is 0/255 full-res."""
    h, w = mask_u8.shape
    binm = (mask_u8 >= MASK_THRESH).astype(np.uint8)
    if binm.sum() == 0:
        return False, "empty", {}
    k = odd(w * 0.01)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    clean = cv2.morphologyEx(binm, cv2.MORPH_OPEN, kernel)
    clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, kernel)
    if clean.sum() == 0:
        return False, "empty", {}
    cover = float(clean.sum()) / (h * w)
    if cover < COVER_MIN:
        return False, "cover_low", {"cover": cover}
    if cover > COVER_MAX:
        return False, "cover_high", {"cover": cover}
    n, labels, stats, cents = cv2.connectedComponentsWithStats(clean, connectivity=8)
    # drop specks (< 0.5 % of frame) before counting components
    big = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= 0.005 * h * w]
    if len(big) == 0:
        return False, "empty", {"cover": cover}
    if len(big) > MAX_COMPONENTS:
        return False, "components", {"cover": cover, "components": len(big)}
    keep = np.isin(labels, big).astype(np.uint8)
    edges = 0
    for strip in (keep[0, :], keep[-1, :], keep[:, 0], keep[:, -1]):
        if strip.sum() > 0.02 * strip.size:  # more than a sliver along that edge
            edges += 1
    if edges > MAX_EDGES_TOUCHED:
        return False, "edges", {"cover": cover, "edges": edges}
    largest = max(big, key=lambda i: stats[i, cv2.CC_STAT_AREA])
    bh = stats[largest, cv2.CC_STAT_HEIGHT] / h
    if bh < MIN_BBOX_H:
        return False, "tiny", {"cover": cover, "bbox_h": bh}
    ys, xs = np.nonzero(keep)
    cx = float(xs.mean()) / w
    cy = float(ys.mean()) / h
    return True, "ok", {"cover": cover, "cx": cx, "cy": cy, "components": len(big),
                        "edges": edges, "mask": keep * 255}


def produce(img_bgr, mask_u8, cid):
    h, w = mask_u8.shape
    # background: inpaint the dilated subject so parallax never reveals a halo
    d = odd(w * 0.015)
    dil = cv2.dilate(mask_u8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d)))
    bg = cv2.inpaint(img_bgr, dil, 3, cv2.INPAINT_TELEA)
    bg_tmp = os.path.join(OUT, f".card_{cid}_bg.tmp.jpg")
    cv2.imwrite(bg_tmp, bg, [cv2.IMWRITE_JPEG_QUALITY, 82])
    bg_name = hashed_name(bg_tmp, f"card_{cid}_bg", ".jpg")
    # mask: quarter res, feathered
    small = cv2.resize(mask_u8, (max(1, w // 4), max(1, h // 4)), interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), 3)
    m_tmp = os.path.join(OUT, f".card_{cid}_m.tmp.png")
    cv2.imwrite(m_tmp, small, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    m_name = hashed_name(m_tmp, f"card_{cid}_m", ".png")
    return bg_name, m_name


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--ids", help="comma-separated card ids")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--offset", type=int, default=0)
    ap.add_argument("--rerun-rejects", metavar="REASON",
                    help="re-run only cards currently rejected for REASON (implies --force for them)")
    args = ap.parse_args()

    os.makedirs(OUT, exist_ok=True)
    cards = json.load(open(CARDS))
    if args.ids:
        want = {s.strip() for s in args.ids.split(",")}
        cards = [c for c in cards if str(c["id"]) in want]
    cards = cards[args.offset:]
    if args.limit:
        cards = cards[: args.limit]

    index = load_json(INDEX, {})
    rejects = load_json(REJECTS, {})
    if args.rerun_rejects:
        want = {k for k, v in rejects.items() if v == args.rerun_rejects}
        cards = [c for c in cards if str(c["id"]) in want]
        args.force = True

    from rembg import new_session, remove  # import late: slow
    session = new_session("u2net")

    counts = {"accepted": 0, "skipped": 0}
    t0 = time.time()
    for i, card in enumerate(cards):
        cid = str(card["id"])
        have = index.get(cid) or {}
        bg_p = os.path.join(OUT, os.path.basename(have.get("bg", "")))
        m_p = os.path.join(OUT, os.path.basename(have.get("m", "")))
        if not args.force:
            if have and os.path.exists(bg_p) and os.path.exists(m_p):
                counts["skipped"] += 1
                continue
            if cid in rejects:
                counts["skipped"] += 1
                continue
        path = os.path.join(IMAGES, card["image"])
        img_bgr = cv2.imread(path, cv2.IMREAD_COLOR)
        if img_bgr is None:
            rejects[cid] = "missing"
            counts["missing"] = counts.get("missing", 0) + 1
            continue
        pil = Image.open(path).convert("RGB")
        mask_pil = remove(pil, session=session, only_mask=True, post_process_mask=False)
        mask = np.array(mask_pil.convert("L"))
        if mask.shape != img_bgr.shape[:2]:
            mask = cv2.resize(mask, (img_bgr.shape[1], img_bgr.shape[0]))
        ok, reason, info = gate(mask)
        if not ok:
            rejects[cid] = reason
            remove_named(index.pop(cid, None))
            counts[reason] = counts.get(reason, 0) + 1
        else:
            bg, m = produce(img_bgr, info["mask"], cid)
            old = index.get(cid)
            if old and (old.get("bg") != bg or old.get("m") != m):
                remove_named({k: v for k, v in old.items() if v not in (bg, m)})   # a re-rendering: the old names go, the new ones differ
            index[cid] = {"bg": bg, "m": m,
                          "cx": round(info["cx"], 4), "cy": round(info["cy"], 4),
                          "cover": round(info["cover"], 4)}
            rejects.pop(cid, None)
            counts["accepted"] += 1
        if (i + 1) % 25 == 0:
            save_json(INDEX, index)
            save_json(REJECTS, rejects)
            el = time.time() - t0
            print(f"  {i+1}/{len(cards)}  {el:.0f}s  {counts}", flush=True)

    save_json(INDEX, index)
    save_json(REJECTS, rejects)
    print("done in %.0fs" % (time.time() - t0))
    print("this run:", json.dumps(counts))
    print(f"index.json: {len(index)} accepted; rejects.json: {len(rejects)} rejected")
    by = {}
    for r in rejects.values():
        by[r] = by.get(r, 0) + 1
    print("rejected by reason (all):", json.dumps(by, sort_keys=True))


if __name__ == "__main__":
    main()
