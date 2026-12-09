import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectTsxFiles(full));
    } else if (full.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('design system and accessibility invariants', () => {
  const root = resolve(process.cwd());

  it('index.html allows user viewport scaling (no maximum-scale or user-scalable=no)', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    expect(html).not.toMatch(/user-scalable\s*=\s*no/i);
    expect(html).not.toMatch(/maximum-scale\s*=\s*1/i);
  });

  it('index.css defines CSS custom properties, z-index utilities, and visible focus-visible styles', () => {
    const css = readFileSync(join(root, 'src/index.css'), 'utf8');
    expect(css).toContain('--color-surface-canvas:');
    expect(css).toContain('--color-accent:');
    expect(css).toContain('@utility z-dropdown');
    expect(css).toContain('@utility z-modal');
    expect(css).toContain(':focus-visible');
  });

  it('components use named type-scale classes instead of arbitrary micro pixel font sizes', () => {
    const files = collectTsxFiles(join(root, 'src/components'));
    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/text-\[(8|9|10|11)px\]/.test(content)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('components do not use emoji circles or check/cross glyphs as UI controls', () => {
    const files = collectTsxFiles(join(root, 'src/components'));
    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/[🔴🟠🟡🟢🔵🟣✓✗]/.test(content)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('AI quick buttons use shared layer guards and ToolOptionsBar wraps cleanly on mobile', () => {
    const toolOptions = readFileSync(join(root, 'src/components/toolbar/ToolOptionsBar.tsx'), 'utf8');
    const mobileToolbar = readFileSync(join(root, 'src/components/tooldock/MobileBottomToolbar.tsx'), 'utf8');

    expect(toolOptions).toContain('canInspectLayerForAi');
    expect(toolOptions).toContain('canMutateRasterLayerForAi');
    expect(mobileToolbar).toContain('canInspectLayerForAi');
    expect(mobileToolbar).toContain('canMutateRasterLayerForAi');

    // ToolOptionsBar must wrap below sm rather than clipping options into overflow-hidden.
    expect(toolOptions).not.toMatch(/className="tool-options-bar[^"]*overflow-hidden/);
    expect(toolOptions).toContain('flex-wrap sm:flex-nowrap');
  });
});
