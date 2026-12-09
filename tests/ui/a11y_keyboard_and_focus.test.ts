import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { trapTabKeyInContainer } from '../../src/hooks/useDialogFocusTrap';

describe('Accessibility invariants across menus, panels, and modals', () => {
  it('all modal components declare role="dialog" or use the shared <Modal> component', () => {
    const modalsDir = join(process.cwd(), 'src', 'components', 'modals');
    const files = readdirSync(modalsDir).filter((f) => f.endsWith('.tsx'));
    expect(files.length).toBeGreaterThan(20);

    for (const file of files) {
      const content = readFileSync(join(modalsDir, file), 'utf8');
      const hasDialogRole = content.includes('role="dialog"') || content.includes('<Modal');
      expect(hasDialogRole, `${file} must render role="dialog" or <Modal>`).toBe(true);
    }
  });

  it('MenuBar and MenuDropdown implement WAI-ARIA menubar and keyboard navigation', () => {
    const menuBar = readFileSync(join(process.cwd(), 'src', 'components', 'menubar', 'MenuBar.tsx'), 'utf8');
    const dropdown = readFileSync(join(process.cwd(), 'src', 'components', 'menubar', 'MenuDropdown.tsx'), 'utf8');

    expect(menuBar).toContain('role="menubar"');
    expect(menuBar).toContain('onNavigateMenu');
    expect(dropdown).toContain('role="menu"');
    expect(dropdown).toContain("e.key === 'ArrowDown'");
    expect(dropdown).toContain("e.key === 'ArrowUp'");
    expect(dropdown).toContain("e.key === 'Home'");
    expect(dropdown).toContain("e.key === 'End'");
    expect(dropdown).toContain("e.key === 'Escape'");
  });

  it('RightSidebar implements roving tabIndex and arrow-key tab navigation', () => {
    const sidebar = readFileSync(join(process.cwd(), 'src', 'components', 'panels', 'RightSidebar.tsx'), 'utf8');
    expect(sidebar).toContain('role="tablist"');
    expect(sidebar).toContain('role="tabpanel"');
    expect(sidebar).toContain('tabIndex={selected ? 0 : -1}');
    expect(sidebar).toContain("e.key === 'ArrowRight'");
    expect(sidebar).toContain("e.key === 'ArrowLeft'");
    expect(sidebar).toContain('aria-label="Panels"');
  });

  it('trapTabKeyInContainer cycles focus between first and last focusable elements', () => {
    const focused: string[] = [];
    const makeBtn = (id: string) =>
      ({
        id,
        hasAttribute: () => false,
        getAttribute: () => null,
        offsetParent: {},
        getClientRects: () => [{ width: 10, height: 10 }],
        focus: () => focused.push(id),
      }) as unknown as HTMLElement;

    const first = makeBtn('first');
    const last = makeBtn('last');
    const container = {
      querySelectorAll: () => [first, last],
      contains: (el: unknown) => el === first || el === last,
      focus: () => focused.push('container'),
    } as unknown as HTMLElement;

    const origDoc = globalThis.document;
    try {
      (globalThis as any).document = { activeElement: last };
      let prevented = false;
      const tabEvent = {
        key: 'Tab',
        shiftKey: false,
        preventDefault: () => {
          prevented = true;
        },
      } as unknown as KeyboardEvent;

      expect(trapTabKeyInContainer(tabEvent, container)).toBe(true);
      expect(prevented).toBe(true);
      expect(focused[focused.length - 1]).toBe('first');

      (globalThis as any).document = { activeElement: first };
      const shiftTabEvent = {
        key: 'Tab',
        shiftKey: true,
        preventDefault: () => {},
      } as unknown as KeyboardEvent;
      expect(trapTabKeyInContainer(shiftTabEvent, container)).toBe(true);
      expect(focused[focused.length - 1]).toBe('last');
    } finally {
      (globalThis as any).document = origDoc;
    }
  });
});
