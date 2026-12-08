import { describe, it, expect } from 'vitest';
import { RecentProjects, MemoryRecentStorage, MAX_RECENT, MAX_RECENT_BYTES, type RecentEntry } from '../../src/core/io/recentProjects';
import { timeAgo } from '../../src/components/welcome/RecentFiles';

const entry = (id: string, savedAt: number, size = 10): RecentEntry => ({
  id,
  name: `Project ${id}`,
  width: 100,
  height: 80,
  savedAt,
  thumbnail: '',
  projectJson: 'x'.repeat(size),
});

describe('RecentProjects', () => {
  it('lists newest first without the project data', async () => {
    const r = new RecentProjects(new MemoryRecentStorage());
    await r.record(entry('a', 100));
    await r.record(entry('b', 300));
    await r.record(entry('c', 200));
    const list = await r.list();
    expect(list.map((e) => e.id)).toEqual(['b', 'c', 'a']);
    expect('projectJson' in list[0]).toBe(false);
  });

  it('updates an existing project instead of adding it twice', async () => {
    const r = new RecentProjects(new MemoryRecentStorage());
    await r.record(entry('a', 100));
    await r.record({ ...entry('a', 500), name: 'Renamed' });
    const list = await r.list();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Renamed');
    expect(list[0].savedAt).toBe(500);
  });

  it(`keeps only the newest ${MAX_RECENT}`, async () => {
    const r = new RecentProjects(new MemoryRecentStorage());
    for (let i = 0; i < MAX_RECENT + 3; i++) await r.record(entry(`p${i}`, i));
    const list = await r.list();
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[list.length - 1].id).toBe('p3');
    expect(await r.load('p0')).toBeNull();
  });

  it('skips a project that is too large for the list', async () => {
    const r = new RecentProjects(new MemoryRecentStorage());
    expect(await r.record(entry('big', 1, MAX_RECENT_BYTES + 1))).toBe(false);
    expect(await r.list()).toHaveLength(0);
  });

  it('loads, removes and clears', async () => {
    const r = new RecentProjects(new MemoryRecentStorage());
    await r.record(entry('a', 1));
    await r.record(entry('b', 2));
    expect((await r.load('a'))?.projectJson).toBe('x'.repeat(10));
    await r.remove('a');
    expect((await r.list()).map((e) => e.id)).toEqual(['b']);
    await r.clear();
    expect(await r.list()).toHaveLength(0);
  });
});

describe('timeAgo', () => {
  const now = 1_000_000_000_000;
  it('describes recent times in words', () => {
    expect(timeAgo(now - 20_000, now)).toBe('just now');
    expect(timeAgo(now - 60_000, now)).toBe('1 minute ago');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 hours ago');
    expect(timeAgo(now - 30 * 3_600_000, now)).toBe('yesterday');
    expect(timeAgo(now - 4 * 86_400_000, now)).toBe('4 days ago');
  });
});
