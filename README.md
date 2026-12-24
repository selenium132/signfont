# Signfont
**Live: https://signfont.amplify.app** (no account needed: [use a sample photo](https://signfont.amplify.app/#photo), [be the painter, then the shop](https://signfont.amplify.app/shelf.html#/try), [see the shelf](https://signfont.amplify.app/shelf.html))

Video (2:51): https://www.youtube.com/watch?v=QA9FnmP-2QU

Signfont is for a small shop with an old hand-painted sign that now needs a second one, for its hours or its prices, in the same lettering.

![The front page: a painted sign photographed in 1941 or 1942, and the same photograph with the words typed below it](docs/shots/front.png)

1. **Photograph the old sign**, put four rings around one line, and type what it says.
2. **Signfont takes the letters off it**, asks about the ones it is unsure of, and builds the missing ones from their parts.
3. **Type your hours.** They appear on the sign in your photo. Save the .ttf for the printer.
4. **A letter looks wrong?** Give the lettering a page and send a sign painter the link. They redraw the letter there, without an account. When the shop takes it, Postgres checks the outline and writes the next version of the .ttf.

Made for the AWS competition [Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas).

## Run it
```
npm ci
npx vite               # the site. Making fonts needs no server
npm test               # 239 checks on the database rules, in a Postgres inside Node. No AWS, no Docker
npm run build          # static site in dist/
```
The shelf needs its backend. This stands in for it on your computer:
```
node tools/local_backend.mjs 3001      # prints two variables
AMPLIFY_BACKEND_URL=http://localhost:3001 AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1.local npx vite
```
To put it on your own AWS account: `docs/DEPLOY.md`.

## Built with the AWS Amplify skill
The `aws-amplify` skill of the [Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws) was installed in this project before the first line of code:
```
npx skills add aws/agent-toolkit-for-aws/plugins/aws-core/skills --skill aws-amplify
```
- The installed skill is in this repository: [`.claude/skills/aws-amplify`](.claude/skills/aws-amplify/SKILL.md), with its source and hash in [`skills-lock.json`](skills-lock.json).
- Which of its pages were read at which stage, and what was decided from them, is in [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md).

| Amplify Gen 3 | What it does here | Where |
|---|---|---|
| Hosting | Serves the two pages, each with its own policy on what it may connect to | `amplify.jsonc`, `index.html`, `shelf.html` |
| Postgres | Checks a painter's outline, puts it into the font file and works out its checksums again | `migrations/` |
| Row level security | Shop, painter with a link, visitor and checker each see only their part | `migrations/`, `test/shelf_db.mjs` |
| Sign-in | For the shop only. The painter needs just the link | `src/ui/shelf.js` |
| Data API | The only address the shelf may talk to | `src/ui/shelf.js` |

## Where things are
| | |
|---|---|
| `src/engine/` | From a photograph to letters to a .ttf. No libraries |
| `src/ui/` | The pages |
| `migrations/` | The database: tables, rules and functions |
| `test/` | Checks on the engine, the database, the pages and the deployed site |
| `tools/` | Makes the front page's files, the samples and the stand-in backend |

## What to know before trusting it
- The large sign on the front page and five of the twelve below it are photographs of real signs (`samples/photos.json`, credits on the page and in LICENSES.md). The other seven are drawings made by `tools/make_signs.py`. The corners of all thirteen are given by hand or from the drawing data, not by the automatic finder, which picks the wrong edge on HOTEL.
- Shulman’s Market, a sample on the photo page, is a photograph of 1941 or 1942. Its four corners are given; the letters are read in the browser like any other photo.
- Twenty real photographs were tried for the front page: 17 read well, 12 repainted well, 5 were used. The reasons are in `docs/REAL_PHOTOS.md`.
- On fifteen real photographs the letters were found 38% of the time unaided and 79% with the corners set by hand (`docs/REAL_PHOTOS.md`). That is why setting the corners is the first thing you do.
- Signfont builds A–Z, 0–9 and `& ? ! . , - ' : / + ( ) % @ $ ‘ ’ “ ” £ € ¥` and accents such as é and ñ, plus small letters when the sign has some. Kana and kanji appear only if they are on the sign. Anything else shows as an empty box.
- A found letter can be the wrong shape. Each box is compared with the letter you typed, and a doubtful one is marked `?` and has to be answered before a font is made. So does a letter that was not found: draw a box around it, or leave it out. On 24 photographs read with the right words, 22 of 362 boxes got a `?`, some of them on worn or cut letters. On 33 photographs read with words that are not there (66 readings), 63 got a `?` and the other 3 had letters reported as not found (`test/doubt.mjs`).
- Rings may be drawn close. With the rings right against the letters, 25 of 29 signs are read completely (5 before the reader looked outside the rings). Cut into the letters by 2% of the line's width, 24 are (`test/frame.mjs`; `--plain` shows the old way).
- Letters cut across by something, such as a neon tube, are closed where the board does not show through the gap. A letter still in strips gets a `?`. Small nicks do not: the G of AUTO PAINTING passed without one.
- Ornament such as serifs and curls stays on the letters taken from the sign. Letters drawn with the pen are plain.
- The photo stays in the browser. If you give the lettering a page, the font and the sign's two colours are sent, and a picture of the sign only if you tick its box. The page's policy is `connect-src 'none'`, and the worker is created inside the page so the same policy covers it. Once a photo is chosen a stricter policy is added, and the page may not load anything either. Moving to another page, opening a window and the video-call connection are not closed by any policy; the code does not use them. `test/leaks_ui.mjs` tries the ways out and says which are open.

## The photographs
The tests on real photographs need pictures that are not in this repository. `test/photos_used.json` lists each one with its Wikimedia Commons page, author and licence (CC0 or public domain). This fetches them at the size used here and puts them where the tests look:
```
python3 tools/fetch_test_photos.py          # all 63 (a few minutes), or name some: C012 r14 hobo
node test/doubt.mjs                         # letters questioned for nothing, and wrong words let through
node test/frame.mjs --quick                 # how closely the rings can be drawn; add --plain for the old way
node test/strays.mjs out/strays             # what is taken off the board
```
Ten photographs were kept for the end, and each was run once. All 95 letters were located (58 in the first five, 37 in the last five). All ten are by John Margolies, Library of Congress, public domain:

- `f1_seafood`: [Bull sign, seafood, Chittenango, New York](https://commons.wikimedia.org/wiki/File:Bull_sign,_seafood,_Chittenango,_New_York_LCCN2017709615.tif)
- `f1_eat`: [Eat sign, Toledo, Ohio](https://commons.wikimedia.org/wiki/File:Eat_sign,_Toledo,_Ohio_LCCN2017709847.tif)
- `f1_dairy`: [Dairy Burger ice cream sign, Bowie, Arizona](https://commons.wikimedia.org/wiki/File:Dairy_Burger_ice_cream_sign,_Bowie,_Arizona_LCCN2017703737.tif)
- `f1_liquor`: [Armadillo sign float, San Antonio, Texas](https://commons.wikimedia.org/wiki/File:Armadillo_sign_float,_San_Antonio,_Texas_LCCN2017709066.tif)
- `f1_cafe`: [Club Cafe Mexican Food sign near Santa Rosa, Santa Rosa, New Mexico](https://commons.wikimedia.org/wiki/File:Club_Cafe_Mexican_Food_sign_near_Santa_Rosa,_Santa_Rosa,_New_Mexico_LCCN2017709629.tif)
- `f2_treat`: [Dairy Treat ice cream sign, Third Street, Dayton, Ohio](https://commons.wikimedia.org/wiki/File:Dairy_Treat_ice_cream_sign,_Third_Street,_Dayton,_Ohio_LCCN2017703723.tif)
- `f2_eastbay`: [East Bay Motel sign, Route 41, Gibsonton, Florida](https://commons.wikimedia.org/wiki/File:East_Bay_Motel_sign,_Route_41,_Gibsonton,_Florida_LCCN2017703598.tif)
- `f2_dixiana`: [Dixiana Motel sign, Vicksburg, Mississippi](https://commons.wikimedia.org/wiki/File:Dixiana_Motel_sign,_Vicksburg,_Mississippi_LCCN2017710496.tif)
- `f2_deans`: [Dean's Restaurant sign, B-40 (Route 66), Tucumcari, New Mexico](https://commons.wikimedia.org/wiki/File:Dean%27s_Restaurant_sign,_B-40_(Route_66),_Tucumcari,_New_Mexico_LCCN2017703675.tif)
- `f2_scheib`: [Earl Scheib sign, Beverly Hills, California](https://commons.wikimedia.org/wiki/File:Earl_Scheib_sign,_Beverly_Hills,_California_LCCN2017707742.tif)

`python3 tools/fetch_test_photos.py f1_dairy f2_treat` fetches those two; give any of the names. What each group gave is in `docs/BUILD_LOG.md`.

The ring positions and the words for each photograph are in `test/wall_photos.json`, `test/real.mjs` and `test/frame.mjs`. Commons may re-encode its smaller copies, so a letter or two can differ.

## The shelf
A shop owner can give a font its own page and send the link to a sign painter. The painter can redraw a letter on that page without an account; when the shop takes it, Postgres checks the outline and writes the next version of the .ttf. `shelf.html#/try` is a sample of both sides, without an account. It uses Amplify Gen 3: Postgres with row level security, sign-in and the data API. Design: `docs/SHARE.md`. Deploying, cost and stopping: `docs/DEPLOY.md`.
The five pages marked Sample on the public shelf were put there by `tools/seed_shelf.mjs`, through the same pages a shop uses. `test/live_walk.mjs` walks through a deployed site from the photo to the deleted page, and `test/live_policy.mjs` asks the browser what each page may connect to.

`npm test` asks the database as strangers, painters, owners and the checker (239 checks). `node test/shelf_ui.mjs chrome 390` walks through the pages and reads every byte that is sent; `test/pass_back_ui.mjs` and `test/sample_ui.mjs` do the redrawing.

## Checks
`node tools/bake.mjs` makes the front page's files. `node test/samples.mjs`, `test/outlines.mjs` and `test/heldout.mjs` measure the engine. `node test/ui.mjs chrome 390` (or `webkit`, `1280`) uses the built page from start to download. `node test/real_ui.mjs out/x 05 09` does the same with real photographs. `node test/own_ui.mjs out/x` tries wrong words, loose corners and sideways photographs, and `node test/first_paint.mjs` checks that the first repaint already uses the signs' fonts.
