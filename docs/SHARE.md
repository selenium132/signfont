# The shelf (design)

**For whom.** The owner of a small shop with an old hand-painted sign. They need a second sign, and the painter asks "which lettering?". The owner sends one link. The painter types the new words, sees which letters were on the old sign, and downloads the font.

**What is kept.** One row in `public.shelf`: the font (about 10 KB), a picture of the sign alone with the new words (left out unless ticked, about 100 KB), which letters came from where, and shop and town (both optional). Files sit in the row as base64. Amplify Gen 3 has no storage of its own, an S3 bucket is billed separately and needs server code, and these files are small.

| State | Who can read it |
|---|---|
| draft | its owner |
| open | anyone with the link. In no list |
| held | its owner and the checker. A doubtful word, or a shop named like the site |
| listed | everyone. A person has looked at it |
| refused | its owner (as "not accepted") and the checker |

**Why the link is a function and the list is a table.** A row that `anon` may select can also be listed by `anon`. So the policy shows only `listed` rows, and `shelf_page(id)` returns one `open` row to someone who already holds its random id. Nobody can read `owner_id` or write `state` (column grants), and no update is granted at all.

**The photo.** `index.html`, where the photo is, keeps `connect-src 'none'`. It leaves the font and the cut-out sign in IndexedDB, and `shelf.html`, the only page allowed to reach the backend, picks them up. The picture is cut along the four corners before it is stored. It does contain the board's own surface from the photo, because that is what the words are painted on; so the box that adds it starts empty, next to the picture itself.

**Limits.** 6 pages a day and 12 in all per person, 150 a day for the site, 120 KB of font, 210 KB of picture, 600 MB in all, 1,000 reports a day. Checked in the database, so a changed page cannot skip them.

**Words.** 119 slurs and curses in English, Japanese and a little Spanish, French and German, kept as hashes. A match refuses the page. A word inside another, or a word that is also a name (Dick's Tyres), only holds it. This list is a first sieve. The person who checks is the real one.

**What was run without an AWS account.** The Amplify local stack needs the AWS CLI and Docker. On this machine (16 GB, swap nearly full, load above 25) neither was started. `tools/local_backend.mjs` runs the same migrations in PGlite, as a non-superuser owner role, and answers the real Amplify SDK. Tables, grants, policies, limits and pages were tested that way. **Not tested that way:** Amplify's own sign-in server, its gateway's error answers, its email, and PostgreSQL 17 (PGlite here is 19). The sign-in server and the gateway were walked through later on the deployed site (`test/live_walk.mjs`).

## Pass back

The painter opens the link, taps a letter that looks wrong, draws it, puts a name and sends it. The shop sees the same words with the old letter and with the new one, and takes it or keeps its own. A letter taken becomes the next version of the font, at the same link. The shop can go back to any version it still has.

**The database makes the font.** The browser sends one outline: whole numbers, at most 400 points. `fix_take` puts it into the font inside Postgres (`private.font_with`): new outline, new width, new offsets, new checksums. Nobody uploads a version, not even the owner, so a version can only be the one before it plus one letter that was checked. `private.font_check` reads the first upload and every result, and lets in only the exact form Signfont writes: known tables laid end to end, right checksums, plain outlines that fill their own bytes.

**The painter needs no account.** What stands in for one is the key in the link. A page has up to four links, one for each painter. The list shows a page without its key, so a page everyone can read is redrawn only by people the shop sent the link to. The shop can change the key. Limits: 6 letters waiting and 12 a day for a link, 60 a day for a page, 2,000 a day for the site, 40 changes a day for a font. The first version and the last twenty are kept.

**Who sees what.** Letters waiting and old fonts: only the owner, by row policy. The key: only the owner. What became of a letter: the browser that sent it, by a random number stored hashed. The page shows the name the painter typed, without characters that cannot be seen. Names like the site's own, and names that mix alphabets, are refused. Nobody checks that the name is theirs. A listed page that changes leaves the list until a person has looked again.

**Two at once.** Taking a letter locks the page's row and names the version on the screen. If another window moved on, the answer is `moved_on` and the page is shown again.

**No push.** Amplify Gen 3 has no realtime, so an open page asks a small function every 4 seconds, and stops after 20 minutes or while hidden.

**Pen or photo.** Both were built and set side by side (`docs/shots/share/tools_compared.png`; the photo is the last 9 of each sign). The photo of a painted 9 gave clean edges but its own weight: far too black on the thin signs. The pen takes its thickness from the sign's own letters, steadies the hand, and fits the height, so the new 9 sits with its neighbours. The pen also needs no paint and no camera to try. The photo was dropped.

**What was run.** `npm test`, and `test/pass_back_ui.mjs` on three signs with a shaky pointer. The fonts were opened with fontTools and set with FreeType (`typed_in_v2.png`). **Not tested:** a real painter's hand, a real phone, Amplify itself, and two database connections at the very same moment (PGlite has one).

**The sample.** `shelf.html#/try` lets one person work both sides without an account: redraw a letter, compare, take it, download. It is not a page on the shelf. The page carries the first font itself. `sample_take` starts from the same font in `private.sample`, runs the same check and the same font writer as `fix_take`, and returns the font without storing it. Earlier versions live in the visitor's tab, so a reload starts over. `tools/sample.mjs` writes both copies from a public domain photo of a grocery's sign. That sign was chosen because its strokes are thick and thin: the computer's F stands out, and one redrawn F puts the word right.

## One person cannot stop it

`migrations/20261223140000_one_person_cannot_stop_it.sql`. A judge playing an attacker found these. The attack was run again after the change.

| Attack | Before | Now |
|---|---|---|
| Call the sample over and over | 3,000 calls closed it for the day, in about 3 minutes | 120 letters a minute for everybody, no limit for a day. 400 calls in a row: 20 built, 380 refused. The next visitor's browser builds the same bytes itself and says so. With the backend switched off it still works to the end |
| Report a page once | An unchecked page closed | It stays open. Its picture is covered until a person has looked. 400 more reports on one page count as 10 |
| Fill the waiting list with one link | Nobody else could send | Six places for each link. A painter with another link gets through, and changing one link leaves the others |
| A name with U+202E, or "Signfont staff" | Taken | Unseen characters are removed. Names like the site's and mixed alphabets are refused |

**Not closed.** Somebody who keeps calling can hold the sample's minute for as long as they go on, so visitors then get the font their browser makes, not the database's. Tickets for each page were considered and left out: a stranger can fetch as many as they like, and telling people apart would need an address or an account. A rude page stays open to people with its link until the checker looks.

**The photo page.** `src/ui/seal.js` adds a second policy when a photo is chosen. Pictures, scripts, styles, fonts, frames, forms and workers no longer load, from this site or any other. Open in both browsers tested: moving to another page, opening a window, and WebRTC.
