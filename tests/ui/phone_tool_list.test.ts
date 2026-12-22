import { describe, expect, it } from 'vitest';
import { getAllToolItems } from '../../src/components/tooldock/toolDefinitions';
import { TOOL_INFO } from '../../src/config/toolInfo';

describe('phone tool list', () => {
  const items = getAllToolItems();
  const ids = items.map((t) => t.id);

  it('lists the tools that hide inside dock groups', () => {
    for (const id of [
      'remove-object',
      'patch',
      'marquee-ellipse',
      'quick-selection',
      'object-select',
      'history-brush',
      'magic-eraser',
      'burn',
      'sponge',
      'sharpen',
      'smudge',
      'paint-bucket',
      'shape-ellipse',
      'shape-line',
      'shape-custom',
    ] as const) {
      expect(ids).toContain(id);
    }
  });

  it('lists each tool once, by its own name, right after its group', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of items) expect(t.label).toBe(TOOL_INFO[t.id].name);
    expect(ids.indexOf('remove-object')).toBe(ids.indexOf('healing') + 1);
  });
});
