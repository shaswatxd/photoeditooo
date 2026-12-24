/**
 * Google and email links come back to the site with the outcome in the address.
 * Returns what to tell the user when that sign-in failed, or null.
 */
export function signInReturnError(href: string): string | null {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const read = (key: string) => url.searchParams.get(key) ?? hash.get(key);
  const error = read('error');
  const code = read('error_code');
  if (!error && !code) return null;
  if (code === 'otp_expired') return 'That sign-in link has expired or was already used. Send a new one.';
  if (error === 'access_denied') return 'Sign-in was cancelled.';
  return 'Sign-in did not finish. Please try again.';
}

/** The address without the sign-in result, so a reload does not repeat it. */
export function withoutSignInResult(href: string): string {
  const url = new URL(href);
  for (const key of ['code', 'error', 'error_code', 'error_description', 'sb']) url.searchParams.delete(key);
  if (/(^#|&)(error|error_code)=/.test(url.hash)) url.hash = '';
  return url.pathname + url.search + url.hash;
}
