#!/usr/bin/env python3
"""One-off migration (RULINGS_R2 S9): give every living-cartoon layer an immutable, content-hashed file name.

  public/living/card_<id>_bg.jpg  ->  public/living/card_<id>_bg.<hash8>.jpg
  public/living/card_<id>_m.png   ->  public/living/card_<id>_m.<hash8>.png

<hash8> = first 8 hex digits of the SHA-256 of the file's bytes (the same rule tools/living.py now applies when it
writes). index.json is rewritten to point at the new names; cx/cy/cover are untouched. Idempotent: a name that already
carries its hash is left alone. Does not touch u2net or re-render anything.

Usage: python3 tools/living_rehash.py [--dry-run]
"""
import argparse
import hashlib
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "living")
INDEX = os.path.join(OUT, "index.json")
HASHED = re.compile(r"^card_\d+_(bg|m)\.[0-9a-f]{8}\.(jpg|png)$")


def hash8(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:8]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    with open(INDEX) as f:
        index = json.load(f)
    renamed = kept = missing = 0
    for cid, e in sorted(index.items(), key=lambda kv: int(kv[0])):
        for key, ext in (("bg", ".jpg"), ("m", ".png")):
            name = os.path.basename(e.get(key) or f"card_{cid}_{key}{ext}")
            src = os.path.join(OUT, name)
            if HASHED.match(name) and os.path.exists(src):
                kept += 1
                continue
            if not os.path.exists(src):
                print(f"missing {name}")
                missing += 1
                continue
            new = f"card_{cid}_{key}.{hash8(src)}{ext}"
            dst = os.path.join(OUT, new)
            if not args.dry_run:
                if os.path.exists(dst) and dst != src:
                    os.remove(src)          # the same bytes already live under the hashed name
                else:
                    os.replace(src, dst)
            e[key] = new
            renamed += 1
    if not args.dry_run:
        tmp = INDEX + ".tmp"
        with open(tmp, "w") as f:
            json.dump(index, f, indent=1, sort_keys=True)
        os.replace(tmp, INDEX)
    print(f"renamed {renamed}, already hashed {kept}, missing {missing}; index entries {len(index)}")


if __name__ == "__main__":
    main()
