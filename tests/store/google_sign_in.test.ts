import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { canReturnFromGoogle, googleSignInUrl, preferSupabaseRedirect, takeGoogleToken } from '../../src/core/cloud/googleSignIn';

const SITE = 'https://photoeditooo.vercel.app';

describe('Google sign-in', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('accepts one answer, only with the state it sent, and gives Google the hashed nonce', async () => {
    const sent = new URL(await googleSignInUrl()).searchParams;
    expect(sent.get('redirect_uri')).toBe(`${SITE}/`);
    const back = `${SITE}/#state=${sent.get('state')}&id_token=abc`;
    const answer = takeGoogleToken(back);
    expect(answer?.token).toBe('abc');
    expect(createHash('sha256').update(answer!.nonce).digest('hex')).toBe(sent.get('nonce'));
    expect(takeGoogleToken(back)).toBeNull();
  });

  it('refuses a token this page did not ask for', async () => {
    expect(takeGoogleToken(`${SITE}/#state=x&id_token=abc`)).toBeNull();
    await googleSignInUrl();
    expect(takeGoogleToken(`${SITE}/#state=x&id_token=abc`)).toBeNull();
  });

  it('is used on the live site only', () => {
    expect(canReturnFromGoogle(SITE)).toBe(true);
    expect(canReturnFromGoogle('http://localhost:3000')).toBe(false);
    preferSupabaseRedirect();
    expect(canReturnFromGoogle(SITE)).toBe(false);
  });
});
