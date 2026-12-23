# Putting it on AWS

All steps but 6 were run on 2026-12-23. Production is https://signfont.amplify.app; `preview` is https://preview-bxqn--signfont.amplify.app. Commands are from the `aws-amplify` skill (Gen 3). Steps marked **owner** need the account holder's yes.

1. **owner** Make the AWS account. Stay on the Amplify **Basic** plan.
2. Install AWS CLI v2, the latest version (`aws --version`; `aws amplifygen3 help` must answer). The install script puts it in `~/.local/bin`.
3. **owner** `aws login --remote` (prints an address and takes a code back, so the default browser is not opened; lasts 12 hours at most), `aws configure set region ap-northeast-1` (this account is refused in us-east-1), then `aws amplifygen3 app list` (an empty list is right).
4. `aws amplifygen3 app get --app signfont` must say it is not found. If it finds one, change `name` in `amplify.jsonc`.
5. `npm ci && npm test && npm run build`
6. If Docker can run on some machine: `aws amplifygen3 local run` there, and open the page it prints. This is the check PGlite cannot give.
7. **owner** `aws amplifygen3 deploy` (goes to `preview`; AWS says the first may wait up to an hour for its database, ours took 35 seconds and the next 28). It makes the app and the backend, applies `migrations/`, builds the site.
8. `aws amplifygen3 migration list --env preview` and `aws amplifygen3 db lint --env preview --level error`. Without Docker, set `AWS_AMPLIFY_PSQL_BIN` to a psql 16 or later (Homebrew: `/opt/homebrew/opt/libpq@18/bin/psql`); `deploy` then lints too, and `db query` needs it. Result: no errors.
9. `node test/live_walk.mjs <Visit address> chrome|webkit 390|1280 out/live full` does the whole walk: policies, font, account, each mistake and its wording, page, link in another window, a letter sent back and taken, report, checker, a full day, delete, `#/try`. On 2026-12-23 all four passed. `full` needs the variable in step 8 and works on `preview` only. It leaves accounts named `walk-…@example.com`; delete them with `backend user delete`.
10. **owner** `aws amplifygen3 deploy -e production`, then the same walk without `full`, and `node test/live_policy.mjs <Visit address> chrome|webkit`. On 2026-12-23 all four walks and both policy tests passed.
11. Make the checker. Sign up on the production site first, then:
    `aws amplifygen3 backend user get --env production --email <email> --output json` (read `Id`)
    **owner** `aws amplifygen3 db query "insert into public.admins (user_id) values ('<Id>')" --env production`
    Do this at once after signing up, and check that `Id` is yours: emails are not verified (below). The checker's page is `/shelf.html#/check`.
12. Put the samples on the shelf: `SIGNFONT_LOGIN=<file with the checker's login> node tools/seed_shelf.mjs <Visit address> put` (`look` instead of `put` sends nothing). Five pages; one account can make six a day.

## What it costs
Basic is $0, and it stops rather than bills ([pricing](https://aws.amazon.com/amplify/pricing/), read 2026-12-23).

| Allowance a month | What we use |
|---|---|
| Backend 100 BCU-hours, preview and production together | Awake at 0.5 BCU while used and 5 minutes after. So **200 hours awake**, or about 2,400 separate visits to the shelf. This is the one that can run out: a shelf visited every five minutes day and night would need about 370 |
| Database 1 GB, preview and production together | We stop at 600 MB of files, about 3,000 pages with typical pictures |
| Builds: 5 vCPU-hours | Building takes 3 to 6 seconds; the site itself runs no server code |
| 100 GB transfer, 1M requests | The front page and own-photo page are files and never wake the backend. A shelf list of 12 is about 1.8 MB |

- When the backend's hours run out, the shelf says it does not answer until the first of the next month (UTC), and then only after `aws amplifygen3 backend resume`. The front page and font making go on. If transfer runs out, the whole site stops until next month.
- **Judging is 16 January to 12 February.** Look once a week: `aws amplifygen3 app get --app signfont` (BCU-hours this month). Past 70 in the first half of a month, **owner** decides on Pro ($20 a month, 300 BCU-hours, overages off by default).
- Basic pauses a backend nobody used for 7 days. Something has to read the shelf at least twice a week; until 13 February 2027 a script outside this repository reads the list once about every two days. `aws amplifygen3 backend resume` wakes it.

## Stopping
- Stop new pages, keep the links: a new migration with `revoke insert on public.shelf from authenticated;`, then deploy.
- Take one page down: `/shelf.html#/check`, or `aws amplifygen3 db query "update public.shelf set state = 'refused' where id = '<id>'" --env production`
- Close the whole shelf: remove the shelf link from `index.html` and the button from `src/ui/photo.js`, and add a migration that revokes `execute` on `shelf_page`.
- **owner** Delete all of it, with everyone's pages: `aws amplifygen3 app delete --app signfont`

## Known gaps
- Email addresses are not verified, so that a judge can try it without waiting for mail (the shared sender is limited to 100 a day). One person can make several accounts; the site-wide limit is what holds. To change it: `"requireEmailVerification": true` in `amplify.jsonc`.
- Nothing tells the checker that a page is waiting. Someone has to open `#/check` every day.
- An owner can delete their pages but not their account. `aws amplifygen3 backend user delete --env production --email <email>` does it, pages included.
