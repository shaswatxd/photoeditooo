/** True when a URL is a bot-wall / challenge interstitial rather than content. */
export function isBotWallUrl(value: string | URL): boolean;

/** True when a response body is the text-only challenge stub. */
export function isBotWallBody(head: Uint8Array | string): boolean;
