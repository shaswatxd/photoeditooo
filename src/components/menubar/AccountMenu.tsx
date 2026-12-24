import React, { useEffect, useRef, useState } from 'react';
import { Cloud, LogOut, Settings, UploadCloud, UserRound } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { notify } from '../common/ToastContainer';

function openSettings(section: string): void {
  try {
    sessionStorage.setItem('photoeditooo:settings-section', section);
  } catch {
    // Storage can be blocked; the event below still selects the section.
  }
  window.dispatchEvent(new CustomEvent('photoeditooo:settings-section', { detail: section }));
  useEditorStore.getState().openModal('settings');
}

const itemClass =
  'w-full flex items-center gap-2.5 px-3 py-2 max-md:py-3 text-left text-ui-sm text-pea-text hover:text-pea-bright hover:bg-pea-hover focus-visible:bg-pea-hover focus-visible:text-pea-bright cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/** The account corner of the top bar: "Sign in" for guests, a picture with a menu when signed in. */
export const AccountMenu: React.FC = () => {
  const configured = useAuthStore((s) => s.configured);
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const busy = useAuthStore((s) => s.busy);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const hasDocument = useEditorStore((s) => s.hasDocument);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => openSettings('account')}
        title={configured ? 'Sign in to sync your settings and projects (optional)' : 'Account & cloud sync'}
        aria-label={configured ? 'Sign in' : 'Account and cloud sync'}
        className={`flex items-center justify-center max-md:size-10 rounded-xs border transition-colors cursor-pointer ${
          configured && initialized
            ? 'md:h-5 md:px-2 text-ui-xs font-medium text-pea-bright border-pea-border hover:border-pea-bright max-md:border-transparent'
            : 'p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover border-transparent hover:border-pea-border'
        }`}
      >
        {configured && initialized ? (
          <>
            <UserRound className="md:hidden size-[18px]" aria-hidden="true" />
            <span className="max-md:hidden">Sign in</span>
          </>
        ) : (
          <Cloud className="size-[13px] max-md:size-[18px]" aria-hidden="true" />
        )}
      </button>
    );
  }

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const run = (action: () => void) => () => {
    close();
    action();
  };

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (e.key === 'ArrowDown') next = (at + 1) % items.length;
    else if (e.key === 'ArrowUp') next = (at - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    items[next]?.focus();
  };

  const signOut = () => {
    void useAuthStore
      .getState()
      .signOut()
      .then(() => notify('Signed out. Your files and settings on this device are untouched.', 'info'))
      .catch((err: unknown) => notify(err instanceof Error ? err.message : 'Sign-out failed', 'error'));
  };

  const saveToCloud = () => {
    void useAuthStore
      .getState()
      .saveCurrentDocumentToCloud()
      .then((saved) => {
        if (saved) notify(`Saved "${saved.name}" to cloud`, 'success');
      })
      .catch((err: unknown) => notify(err instanceof Error ? err.message : 'Could not save to cloud', 'error'));
  };

  const status = syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'error' ? 'Sync failed' : 'Signed in';
  const picture = (size: string) =>
    user.avatarUrl ? (
      <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className={`${size} rounded-full object-cover`} />
    ) : (
      <span
        aria-hidden="true"
        className={`${size} rounded-full bg-pea-bright text-pea-darkest flex items-center justify-center text-ui-xs font-semibold`}
      >
        {user.name.slice(0, 1).toUpperCase()}
      </span>
    );

  return (
    <div ref={rootRef} className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`${user.email} · ${status}`}
        aria-label={`Account: ${user.email}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative flex items-center justify-center p-0.5 max-md:size-10 rounded-full hover:bg-pea-hover cursor-pointer"
      >
        {picture('size-5 max-md:size-7')}
        {syncStatus === 'error' && (
          <span aria-hidden="true" className="absolute top-0 right-0 size-2 rounded-full bg-red-400 border border-pea-darkest" />
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full mt-1 w-64 max-w-[calc(100vw-16px)] bg-pea-panel border border-pea-border shadow-2xl rounded-xs py-1 z-50"
        >
          <div className="flex items-center gap-3 px-3 py-2.5 border-b border-pea-border mb-1">
            <span className="shrink-0">{picture('size-8')}</span>
            <div className="min-w-0">
              <p className="text-ui-sm font-semibold text-pea-bright truncate">{user.name}</p>
              <p className="text-ui-xs text-pea-text truncate">{user.email}</p>
              {syncStatus !== 'idle' && syncStatus !== 'synced' && (
                <p className={`text-ui-xs ${syncStatus === 'error' ? 'text-red-300' : 'text-pea-text'}`}>{status}</p>
              )}
            </div>
          </div>
          <button type="button" role="menuitem" disabled={!hasDocument || syncStatus === 'syncing'} onClick={run(saveToCloud)} className={itemClass}>
            <UploadCloud size={14} aria-hidden="true" />
            <span>Save to cloud</span>
          </button>
          <button type="button" role="menuitem" onClick={run(() => openSettings('account'))} className={itemClass}>
            <Settings size={14} aria-hidden="true" />
            <span>Cloud projects and sync</span>
          </button>
          <div role="separator" className="my-1 border-t border-pea-border" />
          <button type="button" role="menuitem" disabled={busy} onClick={run(signOut)} className={itemClass}>
            <LogOut size={14} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
};
