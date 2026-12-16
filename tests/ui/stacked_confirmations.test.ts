import { describe, it, expect, beforeEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Modal } from '../../src/components/ui';

const root = resolve(process.cwd());

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...collectTsxFiles(full));
    else if (full.endsWith('.tsx')) out.push(full);
  }
  return out;
}

function cssLayer(css: string, name: string): number {
  const match = css.match(new RegExp(`--${name}:\\s*(\\d+)`));
  if (!match) throw new Error(`--${name} is not defined`);
  return Number(match[1]);
}

describe('confirmations asked for by another dialog', () => {
  it('sit above every dialog that can ask for one', () => {
    const css = readFileSync(join(root, 'src/index.css'), 'utf8');
    const confirm = cssLayer(css, 'z-confirm');
    expect(css).toMatch(/@utility z-confirm\s*{\s*z-index: var\(--z-confirm\);/);
    expect(confirm).toBeGreaterThan(cssLayer(css, 'z-modal'));
    // Context menus and toasts still show over a confirmation.
    expect(confirm).toBeLessThan(cssLayer(css, 'z-context'));
    expect(confirm).toBeLessThan(cssLayer(css, 'z-toast'));

    const highestDialog = Math.max(
      ...collectTsxFiles(join(root, 'src/components/modals')).flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/\bz-(\d+)\b/g)].map((m) => Number(m[1]))
      )
    );
    expect(confirm).toBeGreaterThan(highestDialog);
  });

  it('Modal draws on the confirmation layer only when stacked', () => {
    const props = { open: true, onClose: () => {}, title: 'T', titleId: 't', children: 'body' };
    expect(renderToStaticMarkup(createElement(Modal, props))).toContain('z-modal');
    const stacked = renderToStaticMarkup(createElement(Modal, { ...props, stacked: true }));
    expect(stacked).toContain('z-confirm');
    expect(stacked).not.toContain('z-modal');
  });

  it('the unsaved-changes confirmation is stacked', () => {
    // Server rendering reads the store's initial state, so check the source.
    const source = readFileSync(join(root, 'src/components/modals/ConfirmDiscardModal.tsx'), 'utf8');
    expect(source).toMatch(/<Modal\s[^>]*\bstacked\b/);
  });
});

describe('opening another document', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('keeps an unsaved document open in its own tab, so no warning is needed', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 120, height: 80, name: 'Unsaved work' });
    const firstId = useEditorStore.getState().document.id;
    useEditorStore.getState().setDirty(true);

    useEditorStore.getState().initDocument({ width: 200, height: 200, name: 'New project' });

    const after = useEditorStore.getState();
    expect(after.document.name).toBe('New project');
    expect(after.discardConfirmation).toBeNull();
    const kept = after.documents.find((doc) => doc.id === firstId);
    expect(kept?.name).toBe('Unsaved work');
    expect(kept?.isDirty).toBe(true);
    expect(kept?.layers.length).toBe(1);
  });

  it('no open action warns that it replaces the current document', () => {
    const files = [
      'src/App.tsx',
      'src/components/modals/NewDocumentModal.tsx',
      'src/components/welcome/WelcomeScreen.tsx',
      'src/components/welcome/RecentFiles.tsx',
    ];
    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(source, file).not.toMatch(/replaces it|replace your current workspace/);
    }
  });
});
