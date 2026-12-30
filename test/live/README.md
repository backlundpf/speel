# The live SharePoint check

Speel's other tests use fakes, or PnPjs with a stubbed network. This one signs in to a real test
site with Playwright, loads the built packages into a SharePoint page, and runs them there with the
page's own session. PnPjs is wired as an SPFx app wires it, with its retries, form digest and
caching left on. The results are checked over plain REST, not through the code under test.

Run it before trusting a change to `@speel/pnpjs`, or to anything it depends on. It is not part of
`npm run verify` or CI, which have no account to sign in with. They run only the offline tests of
its helpers (`npm run test:live:unit`).

## Setup

1. Node 22.6 or later, `npm ci`, and `npx playwright install chromium`.
2. A site for testing, and an account that owns it and signs in with a password and a one-time code
   from an authenticator app. The conformance suite also needs a second person with an email who
   has visited the site. Nobody signs in as them.
3. Copy `test/live/.env.example` to `test/live/.env` and fill it in. Git ignores it. In a git
   worktree, which does not share ignored files, set `DOTENV_CONFIG_PATH` to another copy instead.

## Running

```bash
npm run test:live                              # everything, about three minutes
npm run test:live -- checks/identity/roles     # one file
npm run test:live -- -g "conformance"          # by name
```

The first run signs in and keeps the session in `test/live/.auth/`. Delete that folder to sign in
again. Lines that start with `FINDING` report what a check learned about SharePoint without
judging it.

SharePoint starts to slow an account down after several full runs in an hour. Run one file at a
time while working on it, and never run two copies at once: each deletes the other's lists.

## What it does to the site

It creates lists and groups titled `SpeelLive-<time>-…` and deletes them when it ends, also after a
failure, past the recycle bin. A run that was killed is cleaned up by the next one. By hand, delete
every list and group whose title starts with `SpeelLive-`.

It changes no permission of the web itself, no permission level, and nothing on a list it did not
create. `helpers/guard.ts` refuses a request that would do the first two, or that names somebody
else's list by its title, in the page and in the REST client. It does not recognise a list named by
its id, or a group, so a new check has to be careful with those.

One trace stays. Breaking an item's permissions makes SharePoint give the signed-in account Limited
Access on the web, and that outlasts the item. An owner can do everything anyway, so it changes
nothing for the account. The scratch groups get the same, and lose it when they are deleted.

## What it prints and keeps

Start it with `npm run test:live` only. That removes the site, the account, the secrets and every
email address from the output. Playwright's HTML and JSON reports and its traces stay off, because
they would record the password as it is typed, and the runner refuses the options that turn them on
or that add workers. `test-results/` may hold screenshots and page
snapshots that show the site. Git ignores it, and it should not be shared.

## Adding a check

- A spec goes under `checks/`, in the folder for its area. It takes its fixtures from
  `fixtures/live.ts`: `live` is a page with `speelLive` in it, `rest` is SharePoint's API from Node,
  and `scratch` makes lists, rows and groups that are cleaned up.
- What `speelLive` offers is in `browser/index.ts`. Code inside `page.evaluate` is type-checked
  against it.
- Give a list `{ unique: true }` if anything on it is granted. A grant aimed at something that
  inherits lands on its nearest parent with its own permissions, and that must not be the web.
- To lose a request, lose every send of it. PnPjs repeats a request whose answer does not arrive,
  and `helpers/batches.ts` counts the sends.
- When SharePoint does something else than expected, that is the result. Report it before changing
  what the check asserts.
