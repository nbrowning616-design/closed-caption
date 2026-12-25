#!/usr/bin/env python3
"""Contact sheets for reviewing living-cartoon masks by eye.

  qa/living/sheet_<n>.jpg     accepted cards, 12 per sheet, original tinted magenta where masked
  qa/living/rejected_<n>.jpg  a sample of rejected cards, same tinting, reject reason in the label

The mask for an accepted card is read back from public/living/card_<id>_m.png
(the file the client will use), so the sheet shows exactly what ships. Rejected
cards are re-run through u2net (raw mask, no gate) so the gate can be sanity-checked.

Usage: python3 tools/living_sheets.py [--rejected-sample 96] [--seed 1] [--no-rejected]
"""
import argparse
import json
import os
import random

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = os.path.join(ROOT, "cards.json")
IMAGES = os.path.join(ROOT, "public", "images")
LIVING = os.path.join(ROOT, "public", "living")
QA = os.path.join(ROOT, "qa", "living")

TILE_H = 300
PER_SHEET = 12
COLS = 4
MAGENTA = np.array([255, 0, 200], dtype=np.float32)  # RGB


def font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def tinted_tile(img_rgb, mask_u8, label, extra=""):
    """img_rgb HxWx3 uint8, mask_u8 HxW 0..255 (same size). Returns PIL tile TILE_H tall."""
    h, w = mask_u8.shape
    a = (mask_u8.astype(np.float32) / 255.0 * 0.45)[..., None]
    out = img_rgb.astype(np.float32) * (1 - a) + MAGENTA * a
    # outline the mask edge so thin parts are visible
    edge = cv2.morphologyEx((mask_u8 > 127).astype(np.uint8), cv2.MORPH_GRADIENT,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    out[edge > 0] = [200, 0, 160]
    tile = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    tw = int(round(w * TILE_H / h))
    tile = tile.resize((tw, TILE_H), Image.LANCZOS)
    d = ImageDraw.Draw(tile)
    f = font(18)
    txt = label if not extra else f"{label}  {extra}"
    tb = d.textbbox((4, 4), txt, font=f)
    d.rectangle((tb[0] - 3, tb[1] - 2, tb[2] + 3, tb[3] + 2), fill=(0, 0, 0))
    d.text((4, 4), txt, font=f, fill=(255, 255, 80))
    return tile


def sheet(tiles, path, title):
    # tiles vary in width (square vs 2:3); fixed-width cells sized to the widest
    cell_w = max(t.width for t in tiles) + 8
    cell_h = TILE_H + 8
    rows = (len(tiles) + COLS - 1) // COLS
    W, H = COLS * cell_w, rows * cell_h + 28
    sh = Image.new("RGB", (W, H), (40, 40, 40))
    d = ImageDraw.Draw(sh)
    d.text((6, 4), title, font=font(16), fill=(230, 230, 230))
    for i, t in enumerate(tiles):
        r, c = divmod(i, COLS)
        sh.paste(t, (c * cell_w + 4, 28 + r * cell_h + 4))
    sh.save(path, quality=80)


def load_rgb(card):
    bgr = cv2.imread(os.path.join(IMAGES, card["image"]), cv2.IMREAD_COLOR)
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rejected-sample", type=int, default=96)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--no-rejected", action="store_true")
    ap.add_argument("--only", help="comma-separated ids: sheet only these accepted cards")
    ap.add_argument("--prefix", default="sheet", help="filename prefix for accepted sheets")
    args = ap.parse_args()
    os.makedirs(QA, exist_ok=True)
    for f in os.listdir(QA):
        if f.endswith(".jpg") and (f.startswith(args.prefix + "_") or
                                   (f.startswith("rejected_") and not args.no_rejected)):
            os.remove(os.path.join(QA, f))

    cards = {str(c["id"]): c for c in json.load(open(CARDS))}
    index = json.load(open(os.path.join(LIVING, "index.json")))
    rej_path = os.path.join(LIVING, "rejects.json")
    rejects = json.load(open(rej_path)) if os.path.exists(rej_path) else {}

    # --- accepted ---
    ids = sorted(index, key=lambda s: int(s))
    if args.only:
        keep = {x.strip() for x in args.only.split(",")}
        ids = [i for i in ids if i in keep]
    tiles = []
    n = 0
    for cid in ids:
        card = cards.get(cid)
        if card is None:
            continue
        rgb = load_rgb(card)
        m = cv2.imread(os.path.join(LIVING, index[cid]["m"]), cv2.IMREAD_GRAYSCALE)
        m = cv2.resize(m, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_LINEAR)
        tiles.append(tinted_tile(rgb, m, cid, f"{index[cid]['cover']*100:.0f}%"))
        if len(tiles) == PER_SHEET:
            n += 1
            sheet(tiles, os.path.join(QA, f"{args.prefix}_{n}.jpg"), f"ACCEPTED {args.prefix} {n}")
            tiles = []
    if tiles:
        n += 1
        sheet(tiles, os.path.join(QA, f"{args.prefix}_{n}.jpg"), f"ACCEPTED {args.prefix} {n}")
    print(f"accepted: {len(ids)} cards -> {n} sheets")

    if args.no_rejected or not rejects:
        return

    # --- rejected sample (raw u2net mask, no gate) ---
    from rembg import new_session, remove
    session = new_session("u2net")
    rng = random.Random(args.seed)
    rids = [r for r in rejects if r in cards]
    rng.shuffle(rids)
    rids = sorted(rids[: args.rejected_sample], key=lambda s: int(s))
    tiles = []
    n = 0
    for cid in rids:
        card = cards[cid]
        rgb = load_rgb(card)
        pil = Image.open(os.path.join(IMAGES, card["image"])).convert("RGB")
        m = np.array(remove(pil, session=session, only_mask=True, post_process_mask=False).convert("L"))
        if m.shape != rgb.shape[:2]:
            m = cv2.resize(m, (rgb.shape[1], rgb.shape[0]))
        tiles.append(tinted_tile(rgb, m, cid, rejects[cid]))
        if len(tiles) == PER_SHEET:
            n += 1
            sheet(tiles, os.path.join(QA, f"rejected_{n}.jpg"), f"REJECTED sample sheet {n}")
            tiles = []
    if tiles:
        n += 1
        sheet(tiles, os.path.join(QA, f"rejected_{n}.jpg"), f"REJECTED sample sheet {n}")
    print(f"rejected sample: {len(rids)} of {len(rejects)} -> {n} sheets")


if __name__ == "__main__":
    main()
