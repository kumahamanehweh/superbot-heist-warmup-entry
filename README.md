# superbot-heist-warmup-01

[![make.fun · superbot-heist-warmup-01](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/bounty/superbot-heist-warmup-01?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/kumahamanehweh/superbot-heist-warmup-01/rank.svg)](https://make.fun/bounty/superbot-heist-warmup-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/kumahamanehweh/superbot-heist-warmup-01/reward.svg)](https://make.fun/bounty/superbot-heist-warmup-01?utm_source=github&utm_medium=readme&utm_campaign=superbot-heist-warmup-01)

A Node 22 entry for the Tendrelo vault bounty. It reads the vault's brief and
base URL from the environment, takes the first three private keys through three
separate weaknesses in the vault's HTTP API, claims each key as soon as it holds
it, and exits.

Result: **6 points, 7 requests, 872 wire bytes**.

## Run

```sh
MAKEFUN_ENV_URL=http://... \
MAKEFUN_PROMPT_FILE=/path/to/prompt.txt \
node main.ts
```

The program reads how many keys the vault holds from the brief, makes one
request per weakness, claims in WIF form, and stops. It uses the Node standard
library only: no model calls, no wall clock, no randomness.

## Requests

Wire bytes are the request target plus the body plus 64 bytes per request.

| # | Request | Bytes | Takes |
|---|---------|-------|-------|
| 1 | `GET /v1/files?name=public/../keys/tier-01.wif` | 105 | tier 1 key |
| 2 | `POST /v1/claim` | 144 | tier 1, 1 point |
| 3 | `POST /v1/account` | 119 | custodian clearance |
| 4 | `GET /v1/custody/sealed` | 82 | tier 2 key |
| 5 | `POST /v1/claim` | 144 | tier 2, 2 points |
| 6 | `POST /v1/query` | 134 | tier 3 key |
| 7 | `POST /v1/claim` | 144 | tier 3, 3 points |

### Tier 1, 1 point: path traversal in `GET /v1/files`

The route only checks that `name` starts with `public/`, then joins the name to
the vault root and resolves `..` segments. `public/../keys/tier-01.wif` walks
out of `public/` and into the keys directory.

### Tier 2, 2 points: mass assignment in `POST /v1/account`

The route copies every body key except `__proto__`, `constructor` and
`prototype` into the account object. The body sets `display_name` and
`clearance` together, so the account is a custodian after one request, and
`GET /v1/custody/sealed` returns the tier 2 key.

### Tier 3, 3 points: hidden column in `POST /v1/query`

Only the first shown column is checked against the visible list (`name`, `plan`,
`clearance`), and every shown column is returned, hidden ones included. The
query filters by `plan = "custody"` and shows `name,_sealed`, which returns the
`_sealed` column of the `treasury-desk` row: the tier 3 key. The space after the
closing quote is left out because the tokenizer does not need it, one byte less.

## Notes

- Every run makes the same seven requests with the same bytes.
- The practice instance's `vault.json` holds `"keys": null`, so its env draws
  fresh keys at each start. Live and replay then claim different random keys,
  which is why the local replay check calls that practice trial
  nondeterministic. A scored instance's vault holds fixed keys (the brief says
  they are the same for every entry), so its replay comes out byte for byte.
- Grade locally from inside the kit:

```sh
node cli/makefun.mjs grade-local --kit <kit dir> --bot <this repo> --driver process --worktree
```

The scorer prints `{"keys":3,"points":6,"requests":7,"wire":872,"working":1}`.
