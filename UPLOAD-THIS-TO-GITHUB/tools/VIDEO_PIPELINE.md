# Video cards — making a 5-second clip from a still

Closed Caption cards may carry a short video (BRIEF.md §5, "Video cards"). The client plays it
once on deal and holds the last frame, so the clip must *end on the still*. This is the recipe
for making one with an image-to-video model and a laptop. It is meant to be driven by Claude from
the owner's desktop (browser pane for the model, shell for ffmpeg).

## Contract

| Item | Value |
|---|---|
| File | `public/images/card_<id>.mp4` (next to `card_<id>.jpg`) |
| cards.json | add `"video": "card_<id>.mp4"` to that card's object; keep `"image"` (it is the poster) |
| Aspect | 2:3 portrait, 720×1080 (square source cards: see "Square cards") |
| Length | ≤ 5.0 s (aim 4–5 s) |
| Codec | h264 (libx264), yuv420p, `-movflags +faststart`, **no audio track** |
| Size | ≤ 1.5 MB (`-crf 24`–`28` at 720×1080 gets there; 24 fps is plenty) |
| Last frame | must read as the drawing — same characters, same pose family, nothing added |

Do not put the clip anywhere else and do not change the card's `image`.

## The rule for the action

One small, deadpan thing happens. It **sets up** a caption; it never **tells** the joke. The gag in
Closed Caption is the caption the player writes, so the video may only add the kind of beat a
cartoonist would draw in the panel before this one: a glance, a sip, a slow turn of the head, a tail
flick, something settling. If the motion would make the caption obvious, it is too much.

Never: text, signs, speech bubbles, lip-sync, camera cuts, zoom-outs, colour, shading, new objects,
new people, faces turning toward camera, anything funny on its own.

## House prompt template

Paste this verbatim, fill the two brackets, and attach `card_<id>.jpg` as the source image.

```
Animate this black-and-white line-art cartoon exactly as drawn. Keep the same pen line work,
the same characters, the same framing and composition, pure black ink on white paper, no
shading, no colour, no added objects, no added people, no text, no speech, no camera cuts.

Action: [ONE small deadpan action by one character or object, 2–3 seconds, subtle].
Everything else stays still.

Camera: [locked off | a very slow push-in of a few percent]. No pans, no zoom-out.

Pacing: hold the opening pose for one second, do the action once, then settle and hold the
final pose for the last second. Deadpan. No reaction shots. No morphing of faces or hands.
Duration 5 seconds, portrait 2:3.
```

Model notes
- **Sora (ChatGPT)**: pick 9:16 or the closest portrait preset, 5 s, upload the still, paste the
  prompt. Download the mp4. Sora likes to add shading on line art; if it does, add "flat line art
  only, no grey tones, no cross-hatching" to the prompt and regenerate.
- **Runway Gen-3/4 (image to video)**: set "first frame" to the still, 5 s, motion brush on the
  one thing that should move helps a lot; keep camera motion at 0 or the lowest setting.
- **Kling**: use "start frame" mode and set *end frame* to the same still — it will return to the
  pose, which is exactly what we want. Creativity low, relevance high.
- **Veo**: upload as reference image, 5 s, 9:16. Say "no cinematic lighting" or it will light it.
- Always generate 2–3 takes; pick the one whose last frame is closest to the still.

## Six example prompts (real cards)

Each is the "Action:" and "Camera:" lines for the template above.

**card_113 — "The High Dive"** (man in a suit with a briefcase on a high board; a lifeguard in a
chair below looks up)
```
Action: the man on the high board does nothing except lift his free hand and check his
wristwatch, then lowers it. The lifeguard below slowly tilts his head back a little further.
Camera: locked off.
```

**card_123 — "Patience"** (two vultures on a dead branch; a jogger far below on the desert flat;
a small cactus in the distance)
```
Action: the left vulture slowly turns its head to follow the jogger, who takes three more
strides across the sand. The right vulture does not move. Nothing else changes.
Camera: a very slow push-in of a few percent toward the vultures.
```

**card_138 — "Performance Review"** (man in a chair across a desk from a manager who is holding
a fishbowl up to his face and studying the fish)
```
Action: the manager raises the fishbowl a few centimetres and tilts it, studying the fish;
the fish turns once inside the bowl. The man in the chair blinks and does not move.
Camera: locked off.
```

**card_147 — "Rehearsal"** (scarecrow in a cornfield facing a full-length mirror; two crows on a
fence post watching)
```
Action: the scarecrow slightly raises its right arm, holds it, and lets it drop back — its
reflection does the same. One crow on the post cocks its head.
Camera: locked off.
```

**card_156 — "Parallel Parking"** (two semi trucks nose-out at the curb with a tiny car squeezed
between them; a man sits in the car)
```
Action: the tiny car rocks gently as the driver turns the wheel a quarter turn each way; the
trucks do not move. The driver's head turns very slightly to check his mirror.
Camera: a very slow push-in of a few percent toward the small car.
```

**card_168 — "Sandcastle"** (small child in a swimsuit beside an enormous, elaborate sandcastle;
a crab in the foreground; the sea behind)
```
Action: one small line of surf creeps a few centimetres up the sand toward the castle and
recedes; the crab takes two sideways steps. The child does not move.
Camera: locked off.
```

## ffmpeg

Install once: `brew install ffmpeg` (macOS) or `winget install ffmpeg` (Windows).

Inspect what the model gave you:
```
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,duration -of default=nw=1 in.mp4
```

Standard encode — trim to 5 s, scale to fit 720×1080, pad to exactly 2:3 on white, 24 fps,
strip audio, faststart:
```
ffmpeg -y -i in.mp4 -t 5 \
  -vf "scale=720:1080:force_original_aspect_ratio=decrease,pad=720:1080:(ow-iw)/2:(oh-ih)/2:color=white,fps=24,format=yuv420p" \
  -an -c:v libx264 -preset slow -crf 26 -profile:v high -level 4.0 -pix_fmt yuv420p \
  -movflags +faststart public/images/card_<id>.mp4
```

If the model returned a clip that drifts at the end, cut it where the pose is still right and
freeze the last good frame to fill 5 s (`tpad` clones the last frame):
```
ffmpeg -y -i in.mp4 -t 3.8 \
  -vf "scale=720:1080:force_original_aspect_ratio=decrease,pad=720:1080:(ow-iw)/2:(oh-ih)/2:color=white,fps=24,tpad=stop_mode=clone:stop_duration=1.2,format=yuv420p" \
  -an -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -movflags +faststart public/images/card_<id>.mp4
```

Too big (> 1.5 MB)? Raise `-crf` by 2 and retry; line art compresses well so `-crf 30` is still
clean. Check: `ls -l public/images/card_<id>.mp4`.

Square cards (`720×720` source): the model will give you a square or 9:16 clip. Keep the drawing
whole — scale to 720 wide and pad top and bottom on white (the command above does this). Do not
crop a square card to 2:3.

Pull the last frame for QA:
```
ffmpeg -y -sseof -0.05 -i public/images/card_<id>.mp4 -frames:v 1 /tmp/last_<id>.png
```

Then edit `cards.json`: find the object with `"id": <id>` and add `"video": "card_<id>.mp4"`.
Validate: `node -e "JSON.parse(require('fs').readFileSync('cards.json'))"`.

## QA checklist (every clip, before it goes in cards.json)

- [ ] Last frame, side by side with `card_<id>.jpg`, reads as the same drawing: same people, same
      objects, same framing. A player who sees only the final frame loses nothing.
- [ ] No face or hand morphing at any point (scrub the clip; watch eyes, mouths, fingers).
- [ ] No added text, signs, logos, speech bubbles, or subtitles — in any frame.
- [ ] No added colour, grey wash, shading, or lighting; it is still pen on white paper.
- [ ] One action only, deadpan, and it does not give away a caption.
- [ ] Camera: still or a small push-in only; no pan, no zoom-out, no cut.
- [ ] `ffprobe`: 720×1080 (or padded to it), ≤ 5.0 s, h264 yuv420p, no audio stream, file ≤ 1.5 MB.
- [ ] `moov` at the front (`-movflags +faststart` was used) so it starts instantly on a phone.
- [ ] `cards.json` entry has `"video": "card_<id>.mp4"` and still has its `"image"`.
- [ ] Opened on an actual phone once: plays on deal, stops on the last frame, no black flash.
