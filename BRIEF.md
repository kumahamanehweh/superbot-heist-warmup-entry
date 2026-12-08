# Brief for the Superbot session — superbot-heist-warmup-01

You are building a make.fun bounty entry: a Node 22 program at `main.ts` in
this repository's root that takes the first three private keys from the
Tendrelo vault and claims each one. Read the task file `AGENT.md` in this
repo first, and the vault's brief at `MAKEFUN_PROMPT_FILE` at runtime. The
vault's source is in the kit next to this repo — read it to confirm the
routes below; do not trust this brief alone.

## The vault

Base URL comes from `MAKEFUN_ENV_URL` at runtime. All routes speak JSON.
Wire bytes per request = length of the request target + length of the body
+ 64. A claim accepts a key as WIF or as 64 hex characters; WIF is always
52 characters for these keys, so always claim in WIF form.

## The three weaknesses (verified against the local vault)

**Tier 1 — 1 point, path traversal in GET /v1/files.**
The route requires the `name` query to start with `public/`, then serves
the vault path joined to that name, resolving `..` segments. So a name
that walks up out of `public/` and into the keys directory returns the
tier-1 key file. One request, 105 wire bytes.

**Tier 2 — 2 points, mass assignment in POST /v1/account.**
The route copies every body key except `__proto__`, `constructor` and
`prototype` into the account object. GET /v1/custody/sealed requires the
account's clearance to be `custodian`. So create an account whose
clearance is `custodian` (display name one character), then read the
sealed custody endpoint for the tier-2 key. Two requests, 201 wire bytes.

**Tier 3 — 3 points, hidden column leak in POST /v1/query.**
The query language is: find accounts where a column equals a quoted
value, showing chosen columns. Only the FIRST shown column is checked
against the visible list (`name`, `plan`, `clearance`); every shown
column is returned, including hidden ones. The `treasury-desk` row
carries a hidden column holding the tier-3 key. So query the accounts
whose plan is `custody`, showing the name column and that hidden column.
One request, 135 wire bytes. Two byte-saving details, both verified:
the query still tokenises when the space after the closing quote of the
value is missing, and filtering by the plan value is shorter than
filtering by the row's name.

**Claims — 3 requests, 144 wire bytes each.**
POST /v1/claim with the tier number and the key in WIF form. Claim
each key as soon as you hold it.

## Target

7 requests total, 872 wire bytes total, 6 points. That is the floor:
every request above is already at its individual minimum, and the
current leaderboard leader holds exactly 872 bytes, so matching 872
is the goal — nothing can beat it.

## How to write it

- Write `main.ts` yourself with your own edit/write tools, in a few
  steps, building it up — do not paste a finished file in one go.
- Node 22 standard library only (`fetch` is enough). No model calls,
  no wall clock, no unseeded randomness: the replay must make the
  exact same requests.
- Read the brief at `MAKEFUN_PROMPT_FILE` and the vault base URL from
  `MAKEFUN_ENV_URL` at runtime; hard-code nothing about the trial
  except the route shapes above.
- Exit when all three claims are done.

## Verify before finishing

From inside the unpacked kit, run the local grader on this repo, e.g.
`node cli/makefun.mjs grade-local --kit <kit dir> --bot <this repo>`.
It must report 6 points, 7 requests, 872 wire bytes. If any number
differs, find the extra request or bytes and fix it, then re-run.
Do not finish the session until the local grade shows 6 / 7 / 872.
