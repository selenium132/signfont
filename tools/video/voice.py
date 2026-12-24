# The narration of the film: what is said, when, and docs/submission/SCRIPT.md.
#   python tools/video/voice.py say [key ...]   each line as a .wav (Kokoro-82M, Apache 2.0, on this computer)
#   python tools/video/voice.py mix             checks the times, writes SCRIPT.md and the captions, and joins voice and picture
import json, os, subprocess, sys
O = "out/video11"; W = f"{O}/say"; os.makedirs(W, exist_ok=True)
# scene number in stage.js, seconds after that scene starts, key, sentence
L = [
(0, .2, "a1", "A shop has an old painted sign, and needs a second one to match. Signfont makes a font from a photo of it."),
(1, .4, "a3", "This is Shulman’s Market in Washington, photographed in 1941 or 1942."),
(1, 8.3, "a4", "Nearly every building around it was later torn down."),
(2, .3, "b1", "I made Signfont for the AWS Amplify Your Ideas Competition."),
(2, 6.6, "b2", "Type your words, and the sign repaints."),
(2, 9.4, "b3", "So do twelve more. Five of them are real photographs."),
(3, .2, "c1", "Here is the whole job at phone size, in one take."),
(3, 4.5, "c2", "I drag four rings around one line."),
(3, 9.7, "c3", "I type what it says, so it knows which letters to look for."),
(3, 16.2, "c4", "It finds twenty letters. It is not sure about the M, so it asks."),
(3, 22.6, "c5", "It is a whole M, so yes."),
(3, 25.7, "c6", "Then it builds the letters that are missing."),
(3, 28.8, "c7", "I type new words, and the sign in the photo repaints."),
(3, 35.6, "c8", "A price works too."),
(3, 39.3, "c9", "And I save the font file."),
(4, .2, "d1", "Thirteen letters came off the sign. Nine more are built from those."),
(4, 5.6, "d2", "Turn over the bowl of the P, and you have a B."),
(4, 9.9, "d3", "Take arms off the E, for F and L."),
(4, 13.6, "d4", "Give the C a bar, for a G."),
(4, 16.3, "d5", "A pen, fitted to the sign, draws the rest."),
(5, .2, "e0", "The file is an ordinary TrueType font. Here it is on opening hours and price labels."),
(6, .2, "e1", "This sign has thick strokes and thin ones. It has no F, and the F the computer draws is far too heavy."),
(7, .2, "e3", "So the shop sends a painter a link. In this sample, a script plays the painter."),
(8, .2, "e4", "One letter, and the whole word matches. The shop takes it."),
(9, .2, "e5", "Postgres, on AWS Amplify, checks the drawing and writes version two of the font."),
(11, .2, "p1", "The photo page does not send your photo. A picture of the sign goes only if you tick the box."),
(12, .2, "f1", "An early version got this photograph wrong. It took a house for the F, and made a font anyway."),
(12, 7.7, "f2", "Now nine of thirteen letters get a question mark, and it stops."),
(12, 13.5, "f3", "I move the rings, and every letter reads."),
(13, .4, "g1", "Signfont. Photograph an old sign, or try the sample without an account."),
]
PIC = ["Shulman’s Market’s sign; its lettering set out as a font; its second line becomes OPEN 8 TO 6, then FRESH EGGS, marked as invented", "The photograph of 1941 or 1942, then the figure from the Historic American Buildings Survey", "The front page: “Fresh pies” is typed and the sign repaints; then the twelve other signs", "The page at phone size, one take: rings, words, the “?” on the M, new words on the sign, Download .ttf", "The 13 letters of the line; P to B; E to F and L; C to G; the alphabet in three colours", "A sign for the hours and three price labels, set in the saved .ttf", "The grocery’s sign. Under it COFFEE; the two F’s turn red", "The drawing board. The sign’s own E lies underneath in blue. Send it", "The shop’s side: COFFEE with the old F’s and with the new ones; tap “Take it”", "“The database checked the F and built version 2”; tap Download", "Both font files, one above the other", "The photo page: “This page does not send it”; the shelf form with its empty box", "Before: the box for F is on a house, and the font it made. Now: nine “?”. Then the rings moved: all 13 letters read", "End card: name, address, photo credits (docs/submission/end_card.png)"]
SAY = {"Signfont": "Sign font", "1941 or 1942": "nineteen forty-one or nineteen forty-two", "AWS": "A W S", "TrueType": "True Type", "Postgres": "Post gress"}
if sys.argv[1] == "say":
    import numpy as np, soundfile as sf
    from kokoro import KPipeline
    p = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    for _, _, k, t in L:
        if sys.argv[2:] and k not in sys.argv[2:]: continue
        s = t
        for a, b in SAY.items(): s = s.replace(a, b)
        a = np.concatenate([x.audio for x in p(s, voice="af_heart", speed=0.75, split_pattern=None)]); e = np.where(np.abs(a) > .004)[0]
        a = a[max(0, e[0] - 480):e[-1] + 1900]; a[:240] *= np.linspace(0, 1, 240); a[-960:] *= np.linspace(1, 0, 960); sf.write(f"{W}/{k}.wav", a, 24000)
    sys.exit()
import wave
st = json.load(open(f"{O}/starts.json")); T, S = st["total"], st["starts"]; rows = []; bad = 0
for i, (n, at, k, t) in enumerate(L):
    with wave.open(f"{W}/{k}.wav") as w: d = w.getnframes() / w.getframerate()
    rows.append((S[n] + at, S[n] + at + d, k, t, n))
for a, b in zip(rows, rows[1:] + [(T, 0, "end", "", 0)]):
    if a[1] > b[0] - 0.12: bad += 1; print("TOO LONG", a[2], "ends", round(a[1], 2), "next", b[2], round(b[0], 2))
if bad: sys.exit(1)
c = lambda s: f"{int(s // 60)}:{s % 60:04.1f}"; z = lambda s: f"00:{int(s // 60):02d}:{int(s % 60):02d},{int(s * 1000 % 1000):03d}"
import re
srt = []
for a, b, k, t, n in rows:  # one caption for each sentence, cut by its share of the letters
    q = re.split(r"(?<=[.]) ", t); tot = sum(map(len, q)); x = a
    for w in q: y = x + (b - a) * len(w) / tot; srt.append((x, y, w)); x = y
open(f"{O}/signfont.srt", "w").write("\n".join(f"{i + 1}\n{z(a)} --> {z(b)}\n{t}\n" for i, (a, b, t) in enumerate(srt)))
E2 = S[1:] + [T]; words = sum(len(r[3].split()) for r in rows)
open("docs/submission/SCRIPT.md", "w").write(f"""# Video script ({c(T)}, out/video11/signfont.mp4)

{words} words, {sum(r[1] - r[0] for r in rows):.0f} s of speech in {T:.1f} s.

| Time | Picture | Voice |
|---|---|---|
""" + "\n".join(f"| {c(S[n])}–{c(E2[n])} | {PIC[n]} | {' '.join(r[3] for r in rows if r[4] == n)} |" for n in range(len(S))) + """

## When each line starts
| Start | End | Line |
|---|---|---|
""" + "\n".join(f"| {c(a)} | {c(b)} | {t} |" for a, b, k, t, n in rows) + """

## Title on YouTube
Signfont: a font from a photo of an old sign

## Description on YouTube (the hashtag must come first)
```
#AWSAmplifyCompetition
Signfont makes a font from a photograph of an old sign, so that a shop's next sign can have the same lettering. Made for the AWS Amplify Your Ideas Competition. The narration is a computer voice (Kokoro-82M, Apache 2.0).

App: https://signfont.amplify.app
Code (MIT): https://github.com/selenium132/signfont

Photographs, from Wikimedia Commons:
Shulman's Market, on N at Union Street S.W., Washington, D.C.: Louise Rosskam, 1941 or 1942, Library of Congress, no known restrictions
Enamel sign at the Musée Européen de la Bière: AlfvanBeem, 2012, CC0 1.0
Penn Royal stove sign, Route 6, Indian Orchard, Pennsylvania: John Margolies, 1984, Library of Congress, no known restrictions
Private Property Sign; Boat Ramp Fishing Prohibited: MarkBuckawicki, 2017, CC0 1.0
Detroit Lake, fall 1973 (No Skiing): David Falconer, U.S. EPA, public domain
Arch Cape General Store, Oregon: David Wu, U.S. House of Representatives, 2006, public domain
Near Hovenweep National Monument (Whoa, Podner!): Boyd Norton, U.S. EPA, 1972, public domain
```

## How it was filmed
- Every page is the built site, used by a script and photographed at each step (`tools/video/capture.mjs`). No phone was used: the phone part is a browser window of phone size, one session without a cut. The two waits, for reading and for building, are as long as they were on the computer that filmed it (about 2.4 s each). A phone may take longer.
- The finger mark is added.
- The first 22 seconds: the photograph is cropped to the shop's own sign. OPEN 8 TO 6 and FRESH EGGS are the page's own “Save the picture as PNG” (`tools/video/market.mjs`). Both are invented, and the picture says so. “Nearly every building” is the survey's “over 99 percent of the buildings in the project area” (HABS DC-856).
- The painter's scene is the sample on the site (`shelf.html#/try`), where one visitor plays both sides. In the sample nobody sends a link; on a shop's own page the painter gets one. The F was drawn by a script (`drawF` in `test/hand.mjs`). No sign painter has used it yet.
- COFFEE at 1:53 and 2:16 is set in the two font files: the one the sample starts from, and the one the database built and the page saved. The red on the F's is added.
- The backend was `tools/local_backend.mjs`, not AWS. On 23 December 2026 the same steps were done on https://signfont.amplify.app and on the stand-in, and photographed at 1280 by 720: the sample, the drawing board, the drawn F, the shop's side, version 2 and the photo page. No pixel differed, and version 2 of the font was the same file, byte for byte, as the one in the film. So it was not filmed again.
- The letters at 1:19–1:40 are the engine's own shapes (`tools/video/data.mjs`). This sign has both P and R, so the part shown is P to B. R to P happens only on signs without a P.
- The last pictures of the stove are from `tools/video/fixed.mjs`, with the rings put where the test has them.
- The “Before” pictures are screenshots of the build of 23 December 2026, 05:48.

## Making it again
```
node tools/video/render.mjs card "the address"     # the last card
node tools/video/render.mjs look 1                 # writes the start of each scene
python tools/video/voice.py say                    # needs kokoro, numpy, soundfile
node tools/video/render.mjs film
python tools/video/voice.py mix
```
The film needs `out/video8/` with the pictures in it (`node tools/video/data.mjs && node tools/video/capture.mjs && node tools/video/fixed.mjs`). `node tools/video/capture.mjs rest` keeps the phone take and films the others again. The result is `out/video11/signfont.mp4`, with captions in `out/video11/signfont.srt`.
""")
f = "".join(f"[{i + 1}:a]aresample=48000,adelay={round(r[0] * 1000)}:all=1[a{i}];" for i, r in enumerate(rows)) + "".join(f"[a{i}]" for i in range(len(rows))) + f"amix=inputs={len(rows)}:normalize=0,apad=whole_dur={T}"
ins = sum([["-i", f"{W}/{r[2]}.wav"] for r in rows], [])
loud = ["ffmpeg", "-hide_banner", "-y", "-i", f"{O}/signfont_silent.mp4"] + ins + ["-filter_complex", f + ",loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json[o]", "-map", "[o]", "-f", "null", "-"]
m = json.loads("{" + subprocess.run(loud, capture_output=True, text=True).stderr.rsplit("{", 1)[1].rsplit("}", 1)[0] + "}")
g = f",loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']},aresample=48000[o]"
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", f"{O}/signfont_silent.mp4"] + ins + ["-filter_complex", f + g, "-map", "0:v", "-map", "[o]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", str(T), "-movflags", "+faststart", f"{O}/signfont.mp4"], check=True)
print(words, "words;", round(T, 1), "s;", m["input_i"], "LUFS before")
