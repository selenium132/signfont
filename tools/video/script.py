# Writes docs/submission/SCRIPT.md and checks that each line fits its picture at 145 words a minute.   python3 tools/video/script.py
import json, re
L = [  # start, end, picture, voice: a list of sentences; (seconds after the start, sentence) waits for its picture
(0, 17, "Shulman’s Market in 1941 or 1942. Then the figure from the Historic American Buildings Survey. Then the photograph again: its second line turns into OPEN 8 TO 6, then FRESH EGGS, marked as invented", ["This is Shulman’s Market in Washington, in 1941 or 1942.", (4.3, "Urban renewal later tore down nearly every building around it."), (8.6, "The photograph still has the lettering."), (11.2, "So here is a new sign for it, with words I made up.")]),
(17, 30.5, "The front page: the originals, then “Open 9 to 5” and “Fresh pies” typed; the signs repaint", ["This is Signfont, my entry for Amplify Your Ideas.", "It makes a font from a photo of your old sign.", "Type your words, and twelve signs repaint.", "Five of them are real."]),
(30.5, 40.1, "The page at phone size, one take: choose the photo, drag four rings round one line", ["Here is the whole job at phone size, in one take.", "I drag four rings around one line.", "One line is enough."]),
(40.1, 46.5, "Same take: type the words, tap Find the letters", ["I type what it says, so it knows which letters to look for."]),
(46.5, 58, "Same take: twenty letters, a “?” on the M, tap “Yes, it is M and nothing else”, tap Make the font", ["It finds twenty letters.", "It is not sure about the M, so it shows me what the font will get.", (8.6, "It is a whole M, so yes.")]),
(58, 69.7, "Same take: “Open 9 to 5”, “Closed Sundays”, “Pies $4.50” on the sign in the photo", ["Now I have a full alphabet.", "I type new words, and the sign in the photo repaints.", "Closed Sundays.", "A price works as well."]),
(69.7, 73.4, "Same take: tap Download .ttf", ["Then I save the font file."]),
(73.4, 78.8, "The 13 letters of the line", ["Thirteen letters came off the sign.", "Nine more are built from those."]),
(78.8, 86.4, "P: its bowl turns over and lands underneath: B", ["Take the bowl of the P, turn it over, put it underneath, and you have a B."]),
(86.4, 91.4, "E, then F and L as arms leave", ["Take arms off the E, and you have F and L."]),
(91.4, 95, "C, a bar slides in: G", ["Give the C a bar: a G."]),
(95, 97.8, "The alphabet in three colours", ["A pen draws the rest."]),
(97.8, 107.3, "A sign for the hours and three price labels, set in the saved .ttf", ["The file is an ordinary TrueType font.", "Here it is on a sign for the hours, and on price labels."]),
(107.3, 115.8, "The grocery’s sign, moving in to GROCERY. Under it COFFEE sets itself; the two F’s turn red: far too heavy", ["This sign has thick strokes and thin ones.", (3.6, "It has no F, and the computer’s F does not fit.")]),
(115.8, 123.5, "The drawing board. The sign’s own E lies underneath in blue. Thick brush: the stem. Thin brush: the arms. Send it", ["The shop sends a painter a link.", "A painter can draw a new F over the sign’s E."]),
(123.5, 129.5, "The shop’s side: COFFEE with the old F’s and with the new ones; tap “Take it”", ["One letter, and the whole word matches.", "The shop takes it."]),
(129.5, 137.4, "“The database checked the F and built version 2”; tap Download. Then both font files, one above the other", ["Postgres on Amplify checks the drawing and writes the new font file.", (5.3, "Version one, and version two.")]),
(137.4, 146.4, "The photo page: “This page does not send it”; the shelf form with its empty box", ["This page does not send your photo.", (3.3, "A picture of the sign goes only if you tick the box.")]),
(146.4, 163.9, "Before: the box for F is on a house, and the font it made. Now: nine “?”, and the message close up. Then the rings moved: all 13 letters read, and the sign repainted", ["An early version got this photograph wrong.", "It took a house for the F and made a font anyway.", (8.2, "Now nine of thirteen letters get a question mark, and the font waits."), (13.7, "I move the rings, and every letter reads.")]),
(163.9, 169.9, "End card: name, address, photo credits (docs/submission/end_card.png)", ["Signfont.", "Photograph an old sign, or try the sample without an account."]),
]
t = lambda s: f"{int(s // 60)}:{s % 60:04.1f}"; bad = 0; rows = []; total = 0
W = lambda x: len(re.findall(r"[\w’'-]+", x)); voice = []
for a, b, pic, say in L:
    at = 0.2; n = 0
    for q in say:
        want, q = q if isinstance(q, tuple) else (at, q)
        if want < at - 0.05: bad += 1; print("TOO EARLY", q, want, round(at, 1))
        voice.append((round(a + want, 1), round(a + want + W(q) / 145 * 60, 1), q)); at = want + W(q) / 145 * 60; n += W(q)
    total += n; bad += at > b - a; rows.append(f"| {t(a)}–{t(b)} | {pic} | {' '.join(q[1] if isinstance(q, tuple) else q for q in say)} | {n} / {n / 145 * 60:.1f} s of {b - a:.1f} |")
END = L[-1][1]; json.dump([{"start": a, "end": b, "text": q} for a, b, q in voice], open("out/video8/voice.json", "w"), ensure_ascii=False, indent=1)
sentences = "\n".join(f"| {i + 1} | {a:.1f} | {t(a)} | {b:.1f} | {q} |" for i, (a, b, q) in enumerate(voice))
open("docs/submission/SCRIPT.md", "w").write(f"""# Video script (2:50, silent cut: out/video9/signfont_silent.mp4)

{total} words. At 145 words a minute that is {total / 145 * 60:.0f} s of speech in {END} s. The last column is words / speech time / picture time.

| Time | Picture | Voice | Fit |
|---|---|---|---|
""" + "\n".join(rows) + """

## When each sentence starts
Start each sentence at its second or a little later, never earlier. “Ends by” is at 145 words a minute. The same list for a program: `out/video8/voice.json`.

| No. | Start (s) | Start | Ends by (s) | Sentence |
|---|---|---|---|---|
""" + sentences + """

## Description on YouTube (the hashtag must come first)
```
#AWSAmplifyCompetition
Signfont makes a font from a photograph of an old sign, so that a shop's next sign can have the same lettering. An entry for Amplify Your Ideas.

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
- The first 17 seconds: the photograph is cropped to the shop's own sign. OPEN 8 TO 6 and FRESH EGGS are the page's own “Save the picture as PNG” (`tools/video/market.mjs`). Both are invented, and the picture says so. “Nearly every building” is the survey's “over 99 percent of the buildings in the project area” (HABS DC-856).
- The painter's scene is the sample on the site (`shelf.html#/try`), where one visitor plays both sides. In the sample nobody sends a link; on a shop's own page the painter gets one. The F was drawn by a script (`drawF` in `test/hand.mjs`). No sign painter has used it yet.
- COFFEE at 1:50 and 2:14 is set in the two font files: the one the sample starts from, and the one the database built and the page saved. The red on the F's is added.
- The backend was `tools/local_backend.mjs`, not AWS. On 23 December 2026 the same steps were done on https://signfont.amplify.app and on the stand-in, and photographed at 1280 by 720: the sample, the drawing board, the drawn F, the shop's side, version 2 and the photo page. No pixel differed, and version 2 of the font was the same file, byte for byte, as the one in the film. So it was not filmed again.
- The letters at 1:13–1:38 are the engine's own shapes (`tools/video/data.mjs`). This sign has both P and R, so the part shown is P to B. R to P happens only on signs without a P.
- The last pictures of the stove are from `tools/video/fixed.mjs`, with the rings put where the test has them.
- The “Before” pictures are screenshots of the build of 23 December 2026, 05:48.

## Changing the last card
```
node tools/video/render.mjs card "the address"
node tools/video/render.mjs film
```
The second command needs `out/video8/` with the pictures in it (`node tools/video/data.mjs && node tools/video/capture.mjs && node tools/video/fixed.mjs`). `node tools/video/capture.mjs rest` keeps the phone take and films the others again. The last 6 s can also be covered with `docs/submission/end_card.png` when the voice is added.
""")
print(total, "words;", bad, "lines too long"); print("\n".join(r.split("|")[1] + r.split("|")[4] for r in rows))
