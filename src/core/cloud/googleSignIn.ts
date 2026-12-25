/**
 * Google sign-in that returns straight to this site, so Google's page names
 * photoeditooo.vercel.app instead of the database's address. Google sends back a signed
 * identity token, which Supabase checks and turns into a session.
 */

/** Public by design: it is part of the address of every sign-in. */
const CLIENT_ID = '545664127688-mtnrprj2dactj6ilfrnkjq8fp1lbh6k1.apps.googleusercontent.com';
/** The only address Google may return to for this; elsewhere Supabase's own redirect is used. */
const SITE = 'https://photoeditooo.vercel.app';
const PENDING_KEY = 'photoeditooo-google-sign-in';

const FALLBACK_KEY = 'photoeditooo-google-fallback';

export const canReturnFromGoogle = (origin: string) => origin === SITE && sessionStorage.getItem(FALLBACK_KEY) === null;

/** After a failed answer, the next try in this tab goes through Supabase's own redirect. */
export const preferSupabaseRedirect = () => sessionStorage.setItem(FALLBACK_KEY, '1');

const randomText = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The address of Google's page. Remembers two random values that the answer has to match. */
export async function googleSignInUrl(): Promise<string> {
  const state = randomText();
  const nonce = randomText();
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ state, nonce }));
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${SITE}/`,
    response_type: 'id_token',
    scope: 'openid email profile',
    state,
    nonce: await sha256(nonce),
    prompt: 'select_account',
  }).toString();
  return url.href;
}

/** The token in the address Google returned to, or null when this page did not ask for it. */
export function takeGoogleToken(href: string): { token: string; nonce: string } | null {
  const answer = new URLSearchParams(new URL(href).hash.slice(1));
  const token = answer.get('id_token');
  if (!token) return null;
  try {
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as { state: string; nonce: string } | null;
    sessionStorage.removeItem(PENDING_KEY);
    return pending && pending.state === answer.get('state') ? { token, nonce: pending.nonce } : null;
  } catch {
    return null;
  }
}
