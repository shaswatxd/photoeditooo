export interface ResolvedTarget {
  ok: true;
  url: URL;
  hostname: string;
}

export interface RejectedTarget {
  ok: false;
  reason: string;
}

export function isPrivateAddress(ip: string): boolean;

export function normalizeTarget(raw: unknown): ResolvedTarget | RejectedTarget;

export function resolveSafeHost(
  hostname: string
): Promise<Array<{ address: string; family: number }>>;
