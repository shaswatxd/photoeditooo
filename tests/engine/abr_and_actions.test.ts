import { describe, it, expect, beforeEach } from 'vitest';
import { decodePackBits, parseAbrFile } from '../../src/core/io/AbrParser';
import { useEditorStore } from '../../src/store/useEditorStore';
import { BUILT_IN_ACTIONS, useActionsStore } from '../../src/store/useActionsStore';

class ByteBuilder {
  private bytes: number[] = [];
  u8(v: number) {
    this.bytes.push(v & 0xff);
    return this;
  }
  u16(v: number) {
    this.bytes.push((v >>> 8) & 0xff, v & 0xff);
    return this;
  }
  u32(v: number) {
    this.bytes.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
    return this;
  }
  i32(v: number) {
    return this.u32(v | 0);
  }
  ascii(s: string) {
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i) & 0xff);
    return this;
  }
  utf16Name(s: string) {
    this.u32(s.length + 1);
    for (let i = 0; i < s.length; i++) this.u16(s.charCodeAt(i));
    this.u16(0);
    return this;
  }
  raw(arr: number[]) {
    this.bytes.push(...arr);
    return this;
  }
  toUint8Array() {
    return new Uint8Array(this.bytes);
  }
}

describe('AbrParser (.ABR brush packs)', () => {
  it('decodes PackBits RLE scanlines accurately', () => {
    // 0x02 => 3 literal bytes: 10, 20, 30
    // 0x80 => -128 no-op
    // 0xfe => -2 => repeat next byte (255) 3 times
    const decoded = decodePackBits(new Uint8Array([0x02, 10, 20, 30, 0x80, 0xfe, 255]), 6);
    expect(Array.from(decoded)).toEqual([10, 20, 30, 255, 255, 255]);
  });

  it('parses ABR v1 raw 8-bit sampled brush tips', () => {
    const body = new ByteBuilder()
      .u32(0) // misc
      .u16(25) // spacing = 0.25
      .u8(1) // antialias
      .u16(0).u16(0).u16(2).u16(2) // short bounds
      .i32(0).i32(0).i32(2).i32(2) // long bounds (2x2)
      .u16(8) // depth
      .u8(0) // raw
      .raw([0, 128, 255, 64])
      .toUint8Array();

    const file = new ByteBuilder()
      .u16(1) // version 1
      .u16(1) // count 1
      .u16(2) // sampled brush type
      .u32(body.length)
      .raw(Array.from(body))
      .toUint8Array();

    const tips = parseAbrFile(file);
    expect(tips).toHaveLength(1);
    expect(tips[0].width).toBe(2);
    expect(tips[0].height).toBe(2);
    expect(tips[0].spacing).toBeCloseTo(0.25, 2);
    expect([tips[0].rgba[3], tips[0].rgba[7], tips[0].rgba[11], tips[0].rgba[15]]).toEqual([0, 128, 255, 64]);
  });

  it('parses ABR v2 PackBits RLE brush tips with UTF-16BE names', () => {
    // 2 rows of 3 pixels each, compressed with PackBits repeat byte
    const row0 = [0xfe, 200]; // repeat 200 three times
    const row1 = [0x02, 10, 20, 240]; // 3 literals
    const body = new ByteBuilder()
      .u32(0)
      .u16(40)
      .utf16Name('Soft Dot')
      .u8(1)
      .u16(0).u16(0).u16(2).u16(3)
      .i32(0).i32(0).i32(2).i32(3)
      .u16(8)
      .u8(1) // PackBits RLE
      .u16(row0.length).u16(row1.length)
      .raw(row0)
      .raw(row1)
      .toUint8Array();

    const file = new ByteBuilder()
      .u16(2) // version 2
      .u16(1)
      .u16(2)
      .u32(body.length)
      .raw(Array.from(body))
      .toUint8Array();

    const tips = parseAbrFile(file);
    expect(tips).toHaveLength(1);
    expect(tips[0].name).toBe('Soft Dot');
    expect(tips[0].width).toBe(3);
    expect(tips[0].height).toBe(2);
    expect(tips[0].spacing).toBeCloseTo(0.4, 2);
    expect([
      tips[0].rgba[3], tips[0].rgba[7], tips[0].rgba[11],
      tips[0].rgba[15], tips[0].rgba[19], tips[0].rgba[23],
    ]).toEqual([200, 200, 200, 10, 20, 240]);
  });

  it('parses ABR v6 subversion 1 8BIM samp sections', () => {
    const brushName = 'Splatter1';
    const entry = new ByteBuilder()
      .u8(brushName.length)
      .ascii(brushName)
      .u8(1) // antialias
      .u32(0) // header bytes
      .i32(0).i32(0).i32(2).i32(2)
      .u16(8)
      .u8(0) // raw
      .raw([50, 100, 150, 200])
      .toUint8Array();

    const sampSection = new ByteBuilder()
      .u32(entry.length)
      .raw(Array.from(entry))
      .toUint8Array();

    const file = new ByteBuilder()
      .u16(6) // version 6
      .u16(1) // subversion 1
      .ascii('8BIM')
      .ascii('samp')
      .u32(sampSection.length)
      .raw(Array.from(sampSection))
      .toUint8Array();

    const tips = parseAbrFile(file);
    expect(tips).toHaveLength(1);
    expect(tips[0].name).toBe('Splatter1');
    expect([tips[0].rgba[3], tips[0].rgba[7], tips[0].rgba[11], tips[0].rgba[15]]).toEqual([50, 100, 150, 200]);
  });

  it('rejects unsupported ABR versions and tiny buffers', () => {
    expect(() => parseAbrFile(new Uint8Array([0, 1]))).toThrow(/too small/i);
    expect(() => parseAbrFile(new Uint8Array([0, 99, 0, 1]))).toThrow(/unsupported/i);
  });
});

describe('Actions / Macros store', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); },
        removeItem: (k: string) => { store.delete(k); },
        clear: () => { store.clear(); },
      },
    });
    useActionsStore.setState({
      customActions: [],
      isRecording: false,
      recordingName: '',
      recordingSteps: [],
      isPlaying: false,
    });
    useEditorStore.getState().initDocument({ width: 64, height: 64, name: 'Test' });
  });

  it('ships 4 built-in actions', () => {
    expect(BUILT_IN_ACTIONS.length).toBe(4);
    expect(BUILT_IN_ACTIONS.every((a) => a.builtIn && a.steps.length > 0)).toBe(true);
  });

  it('records live editor operations and replays them on demand', async () => {
    const actions = useActionsStore.getState();
    const editor = useEditorStore.getState();

    actions.startRecording('Glow Copy');
    editor.duplicateLayer(editor.activeLayerId);
    const activeAfterDup = useEditorStore.getState().activeLayerId;
    editor.setLayerBlendMode(activeAfterDup, 'screen');
    editor.setLayerOpacity(activeAfterDup, 0.5);
    editor.commitLayerOpacity(activeAfterDup);

    const saved = useActionsStore.getState().stopRecording();
    expect(saved).not.toBeNull();
    expect(saved!.name).toBe('Glow Copy');
    expect(saved!.steps).toHaveLength(3);

    const layerCountBefore = useEditorStore.getState().layers.length;
    const playRes = await useActionsStore.getState().playAction(saved!.id);
    expect(playRes.ok).toBe(true);
    expect(playRes.ran).toBe(3);

    const stateAfter = useEditorStore.getState();
    expect(stateAfter.layers.length).toBe(layerCountBefore + 1);
    const top = stateAfter.layers.find((l) => l.id === stateAfter.activeLayerId);
    expect(top?.blendMode).toBe('screen');
    expect(top?.opacity).toBeCloseTo(0.5, 2);
  });

  it('exports and imports JSON safely while rejecting invalid step types', () => {
    const exported = useActionsStore.getState().exportActionJson('builtin-soft-glow');
    expect(exported).toBeTruthy();

    const importedCount = useActionsStore.getState().importActionsJson(exported!);
    expect(importedCount).toBe(1);
    expect(useActionsStore.getState().customActions).toHaveLength(1);

    expect(() =>
      useActionsStore.getState().importActionsJson(
        JSON.stringify({ name: 'Bad', steps: [{ type: 'eval-script', label: 'nope' }] })
      )
    ).toThrow(/no valid actions/i);
  });
});
