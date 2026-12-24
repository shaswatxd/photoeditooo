import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { signInReturnError, withoutSignInResult } from '../../src/core/cloud/signInReturn';

const site = 'https://example.com/';

describe('coming back from a sign-in', () => {
  it('says what went wrong, from the query or the hash', () => {
    expect(signInReturnError(site)).toBeNull();
    expect(signInReturnError(`${site}?code=abc`)).toBeNull();
    expect(signInReturnError(`${site}?error=access_denied`)).toMatch(/cancelled/);
    expect(signInReturnError(`${site}#error=access_denied&error_code=otp_expired`)).toMatch(/expired/);
    expect(signInReturnError(`${site}?error=server_error`)).toMatch(/try again/);
  });

  it('removes only the sign-in result from the address', () => {
    expect(withoutSignInResult(`${site}?code=abc&tool=crop#layers`)).toBe('/?tool=crop#layers');
    expect(withoutSignInResult(`${site}?error=x#error=x&error_code=y`)).toBe('/');
  });
});

describe('logo', () => {
  it('is the same drawing in the browser tab and in the app', () => {
    const shapes = (file: string) => [...readFileSync(file, 'utf8').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
    const tab = shapes('public/favicon.svg');
    expect(tab).toHaveLength(2);
    expect(shapes('src/components/brand/PhotoeditoooLogo.tsx')).toEqual(tab);
  });
});
