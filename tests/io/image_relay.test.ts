import { describe, it, expect } from 'vitest';
import { normalizeTarget, isPrivateAddress, resolveSafeHost } from '../../api/_lib/target.mjs';
import { isBotWallUrl, isBotWallBody } from '../../api/_lib/botwall.mjs';

function accepted(raw: string) {
  const target = normalizeTarget(raw);
  if (!target.ok) throw new Error(`expected ${raw} to be accepted: ${target.reason}`);
  return target;
}

describe('image relay target validation', () => {
  it('accepts public http(s) URLs', () => {
    const result = accepted('https://images.pexels.com/photos/415829/pexels-photo-415829.jpeg');
    expect(result.hostname).toBe('images.pexels.com');
  });

  it('assumes https for scheme-less input', () => {
    const result = accepted('example.com/cat.jpg');
    expect(result.url.href).toBe('https://example.com/cat.jpg');
  });

  it('promotes protocol-relative URLs', () => {
    const result = accepted('//cdn.example.com/a.png');
    expect(result.url.protocol).toBe('https:');
  });

  it('rejects non-http protocols and credentials', () => {
    expect(normalizeTarget('javascript:alert(1)').ok).toBe(false);
    expect(normalizeTarget('ftp://example.com/a.png').ok).toBe(false);
    expect(normalizeTarget('file:///etc/passwd').ok).toBe(false);
    expect(normalizeTarget('https://user:pass@example.com/a.png').ok).toBe(false);
    expect(normalizeTarget('').ok).toBe(false);
    expect(normalizeTarget(null).ok).toBe(false);
  });

  it('blocks localhost, metadata hosts and internal suffixes', () => {
    expect(normalizeTarget('http://localhost:3000/a.png').ok).toBe(false);
    expect(normalizeTarget('http://metadata.google.internal/computeMetadata').ok).toBe(false);
    expect(normalizeTarget('http://printer.local/a.png').ok).toBe(false);
    expect(normalizeTarget('http://db.internal/a.png').ok).toBe(false);
  });
});

describe('private address detection', () => {
  const privateIps = [
    '127.0.0.1',
    '0.0.0.0',
    '10.1.2.3',
    '172.16.5.4',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '198.18.0.1',
    '224.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '192.88.99.1',
    // Non-canonical spellings of loopback and IPv4-mapped addresses.
    '0:0:0:0:0:0:0:1',
    '::ffff:7f00:1',
    '0:0:0:0:0:ffff:a9fe:a9fe',
    '::127.0.0.1',
    // IPv6 forms that embed or translate to a private IPv4 address.
    '64:ff9b::7f00:1',
    '64:ff9b::169.254.169.254',
    '64:ff9b:1::1',
    '2002:7f00:1::1',
    '2002:c0a8:101::1',
    '2001:0:4136:e378::1',
    // Other non-public IPv6 ranges.
    'fe80::1%eth0',
    'fec0::1',
    'ff02::1',
    '100::1',
    '2001:db8::1',
  ];

  const publicIps = [
    '8.8.8.8',
    '1.1.1.1',
    '93.184.216.34',
    '2606:4700:4700::1111',
    '::ffff:8.8.8.8',
    '64:ff9b::808:808',
    '2002:808:808::1',
    '2a00:1450:4001:81c::200e',
  ];

  it.each(privateIps)('blocks %s', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(publicIps)('allows %s', (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });

  it('rejects IP literals in private ranges without DNS', async () => {
    await expect(resolveSafeHost('127.0.0.1')).rejects.toThrow(/Blocked/);
    await expect(resolveSafeHost('169.254.169.254')).rejects.toThrow(/Blocked/);
    await expect(resolveSafeHost('::1')).rejects.toThrow(/Blocked/);
  });

  it('allows public IP literals without DNS', async () => {
    const records = await resolveSafeHost('8.8.8.8');
    expect(records[0].address).toBe('8.8.8.8');
  });
});

describe('image relay target auto-unwrapping', () => {
  it('automatically resolves Pexels photo pages to direct CDN image URLs', () => {
    const target = accepted('https://www.pexels.com/photo/mountain-landscape-414612/');
    expect(target.hostname).toBe('images.pexels.com');
    expect(target.url.href).toContain('images.pexels.com/photos/414612/');
  });

  it('automatically resolves Unsplash photo pages to direct CDN image URLs', () => {
    const target = accepted('https://unsplash.com/photos/mountain-1506744038136-46273834b3fb');
    expect(target.hostname).toBe('images.unsplash.com');
    expect(target.url.href).toContain('images.unsplash.com/photo-1506744038136-46273834b3fb');
  });

  it('automatically resolves Wikimedia File pages to Special:FilePath', () => {
    const target = accepted('https://commons.wikimedia.org/wiki/File:Sample.jpg');
    expect(target.url.href).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Sample.jpg');
  });

  it('automatically resolves Google Drive preview links to uc view export', () => {
    const target = accepted('https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view');
    expect(target.url.href).toBe('https://drive.google.com/uc?export=view&id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs');
  });
});

describe('image relay bot-wall detection', () => {

  it('recognises a proof-of-work challenge redirect', () => {
    // Unsplash answers a server with this interstitial and the browser passes it
    // by running JavaScript; the relay must say so instead of calling it a photo.
    expect(
      isBotWallUrl('https://unsplash.com/.within.website?redir=%2Fphotos%2FeXHeq48Z-Q4')
    ).toBe(true);
    expect(isBotWallUrl('https://challenges.cloudflare.com/turnstile/v0/api.js')).toBe(true);
  });

  it('leaves ordinary image and page hosts alone', () => {
    expect(isBotWallUrl('https://images.pexels.com/photos/415829/pexels-photo-415829.jpeg')).toBe(false);
    expect(isBotWallUrl('https://unsplash.com/photos/body-of-water-eXHeq48Z-Q4')).toBe(false);
    expect(isBotWallUrl('not a url')).toBe(false);
  });

  it('recognises the text-only challenge stub body', () => {
    const encode = (text: string) => new TextEncoder().encode(text);
    expect(isBotWallBody(encode('Authorization required'))).toBe(true);
    expect(isBotWallBody(encode('<html><body>hello</body></html>'))).toBe(false);
    expect(isBotWallBody(new Uint8Array(0))).toBe(false);
  });
});
