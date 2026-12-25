import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLookForSignIn, myLooks, saveMyLook, saveWaitingLook } from '../../src/store/myLooks';
import { useActionsStore } from '../../src/store/useActionsStore';
import { useAuthStore } from '../../src/store/useAuthStore';
import { needsSignIn, useSignInPrompt } from '../../src/store/useSignInPrompt';
import { savingNeedsAccount, withAccount } from '../../src/store/accountGate';
import { useEditorStore } from '../../src/store/useEditorStore';
import { saveToCloud } from '../../src/components/common/saveToCloud';

const looks = () => myLooks(useActionsStore.getState().customActions);
const user = { id: 'u1', email: 'a@example.com', name: 'A' };

describe('my looks', () => {
  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
    useActionsStore.getState().replaceCustomActions([]);
    useAuthStore.setState({ configured: true, initialized: true, user: null });
    useSignInPrompt.setState({ reason: null });
  });

  it('keeps the settings through the same clean-up a sync does', () => {
    expect(saveMyLook('  Rainy  ', { contrast: 40 })).toBe(true);
    useActionsStore.getState().replaceCustomActions(JSON.parse(JSON.stringify(useActionsStore.getState().customActions)));
    expect(looks()).toMatchObject([{ name: 'Rainy', adjustments: { contrast: 40 } }]);
  });

  it('never drops an older look to make room', () => {
    for (let i = 0; i < 40; i++) expect(saveMyLook(`Look ${i}`, { hue: i })).toBe(true);
    expect(saveMyLook('One more', { hue: 1 })).toBe(false);
    expect(looks()).toHaveLength(40);
  });

  it('saves a waiting look once, and forgets one that waited too long', () => {
    keepLookForSignIn('Later', { tint: 5 });
    expect(saveWaitingLook()).toBe('Later');
    expect(saveWaitingLook()).toBeNull();
    keepLookForSignIn('Old', { tint: 5 });
    expect(saveWaitingLook(Date.now() + 2 * 60 * 60 * 1000)).toBeNull();
    expect(looks()).toHaveLength(1);
  });

  it('asks for an account only when there is one to have and nobody is signed in', async () => {
    expect(needsSignIn()).toBe(true);
    await saveToCloud();
    expect(useSignInPrompt.getState().reason).toBe('cloud');
    useAuthStore.setState({ user });
    expect(needsSignIn()).toBe(false);
    useAuthStore.setState({ configured: false, user: null });
    expect(needsSignIn()).toBe(false);
  });

  it('runs an AI command after the sign-in it asked for, and not when declined', async () => {
    let runs = 0;
    const command = withAccount('test', async () => ++runs);
    void command();
    await Promise.resolve();
    expect(useSignInPrompt.getState().reason).toBe('ai');
    useSignInPrompt.setState({ reason: null });
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(0);

    const second = command();
    useAuthStore.setState({ user });
    useSignInPrompt.setState({ reason: null });
    expect(await second).toBe(1);
  });

  it('asks before AI tools and dialogs, and leaves the others open to everyone', async () => {
    const editor = useEditorStore.getState();
    editor.setActiveTool('brush');
    editor.openModal('looks');
    expect(useEditorStore.getState()).toMatchObject({ activeTool: 'brush', modalOpen: 'looks' });
    editor.setActiveTool('remove-object');
    editor.openModal('smart-upscale');
    expect(useEditorStore.getState()).toMatchObject({ activeTool: 'brush', modalOpen: 'looks' });
    expect(useSignInPrompt.getState().reason).toBe('ai');
    useSignInPrompt.setState({ reason: null });
    editor.openModal(null);
  });

  it('lets a returning user work offline', () => {
    localStorage.setItem('photoeditooo-signed-in', '1');
    expect(needsSignIn()).toBe(true);
    vi.stubGlobal('navigator', { onLine: false });
    expect(needsSignIn()).toBe(false);
    localStorage.removeItem('photoeditooo-signed-in');
    expect(needsSignIn()).toBe(true);
  });

  it('keeps plain pictures at their own size free to save', () => {
    for (const format of ['png', 'jpeg', 'webp', 'json']) expect(savingNeedsAccount(format)).toBe(false);
    for (const format of ['psd', 'pdf', 'tiff', 'svg']) expect(savingNeedsAccount(format)).toBe(true);
    expect(savingNeedsAccount('png', 2)).toBe(true);
    expect(savingNeedsAccount('png', 0.5)).toBe(false);
  });
});
