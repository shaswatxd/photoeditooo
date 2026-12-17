import { describe, it, expect } from 'vitest';
import { isDialogOpen, isTypingTarget } from '../../src/utils/keyboardTargets';

const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, ...extra }) as unknown as EventTarget;

describe('Keys typed into fields stay out of editor shortcuts', () => {
  it('treats text fields, dropdowns and editable text as typing', () => {
    expect(isTypingTarget(el('INPUT'))).toBe(true);
    expect(isTypingTarget(el('TEXTAREA'))).toBe(true);
    // Typing M in the blend list picks Multiply; it must not switch tools too.
    expect(isTypingTarget(el('SELECT'))).toBe(true);
    expect(isTypingTarget(el('DIV', { isContentEditable: true }))).toBe(true);
  });

  it('leaves the canvas, buttons and the page to the shortcuts', () => {
    expect(isTypingTarget(el('CANVAS'))).toBe(false);
    expect(isTypingTarget(el('BUTTON'))).toBe(false);
    expect(isTypingTarget(el('DIV'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });

  it('counts a dialog from the store as owning the keyboard', () => {
    expect(isDialogOpen('canvas-size')).toBe(true);
    expect(isDialogOpen(null)).toBe(false);
  });
});
