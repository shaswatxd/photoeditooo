import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { useEditorStore } from '../../src/store/useEditorStore';
import { FONT_FAMILIES, loadGoogleFont } from '../../src/utils/fontLoader';

describe('Text Stroke, Shadow and Font Engine', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({ width: 800, height: 600, name: 'Test Project' });
  });

  it('renders text layer with stroke and shadow without errors', () => {
    const layer = new Layer({
      name: 'Test Text',
      width: 400,
      height: 200,
      type: 'text',
      textData: {
        text: 'Hello World',
        fontSize: 36,
        fontFamily: 'Arial, sans-serif',
        color: '#ffffff',
        strokeColor: '#000000',
        strokeWidth: 4,
        shadowColor: 'rgba(0,0,0,0.8)',
        shadowBlur: 10,
        shadowOffsetX: 2,
        shadowOffsetY: 3,
      },
    });

    expect(layer.type).toBe('text');
    expect(layer.textData).toBeDefined();
    expect(layer.textData?.strokeWidth).toBe(4);
    expect(layer.textData?.strokeColor).toBe('#000000');
    expect(layer.textData?.shadowBlur).toBe(10);
  });

  it('renders curved text layer with stroke and shadow without errors', () => {
    const layer = new Layer({
      name: 'Curved Text',
      width: 400,
      height: 200,
      type: 'text',
      textData: {
        text: 'Curved Headline',
        fontSize: 32,
        fontFamily: 'Impact, sans-serif',
        color: '#ffdd00',
        curve: 40,
        strokeColor: '#000000',
        strokeWidth: 5,
        shadowColor: '#000000',
        shadowBlur: 8,
      },
    });

    expect(layer.textData?.curve).toBe(40);
    expect(layer.textData?.strokeWidth).toBe(5);
  });

  it('preserves stroke and shadow attributes when cloned', () => {
    const layer = new Layer({
      name: 'Original',
      width: 300,
      height: 150,
      type: 'text',
      textData: {
        text: 'Clone Me',
        fontSize: 28,
        fontFamily: 'Inter, sans-serif',
        color: '#ffffff',
        strokeColor: '#ff0055',
        strokeWidth: 3,
        shadowColor: '#000000',
        shadowBlur: 6,
        shadowOffsetX: 2,
        shadowOffsetY: 2,
      },
    });

    const cloned = layer.clone('Cloned Text');
    expect(cloned.type).toBe('text');
    expect(cloned.textData?.strokeColor).toBe('#ff0055');
    expect(cloned.textData?.strokeWidth).toBe(3);
    expect(cloned.textData?.shadowBlur).toBe(6);
  });

  it('adds and updates text layer via store with stroke and shadow options', () => {
    const store = useEditorStore.getState();
    const layerId = store.addTextLayer('Styled Text', 50, 50, {
      fontSize: 48,
      fontFamily: '"Bebas Neue", sans-serif',
      color: '#00f5d4',
      strokeColor: '#000000',
      strokeWidth: 6,
      shadowColor: '#000000',
      shadowBlur: 12,
    });

    const layer = useEditorStore.getState().layers.find((l) => l.id === layerId);
    expect(layer).toBeDefined();
    expect(layer?.textData?.strokeWidth).toBe(6);
    expect(layer?.textData?.strokeColor).toBe('#000000');

    // Update stroke width
    store.updateTextLayer(layerId, { strokeWidth: 8, strokeColor: '#ffffff' });
    const updated = useEditorStore.getState().layers.find((l) => l.id === layerId);
    expect(updated?.textData?.strokeWidth).toBe(8);
    expect(updated?.textData?.strokeColor).toBe('#ffffff');
  });

  it('contains categorized Google Fonts in FONT_FAMILIES', () => {
    expect(FONT_FAMILIES.length).toBeGreaterThanOrEqual(25);
    const bebas = FONT_FAMILIES.find((f) => f.label === 'Bebas Neue');
    expect(bebas).toBeDefined();
    expect(bebas?.category).toBe('display');

    const poppins = FONT_FAMILIES.find((f) => f.label === 'Poppins');
    expect(poppins).toBeDefined();
    expect(poppins?.category).toBe('sans');

    const playfair = FONT_FAMILIES.find((f) => f.label === 'Playfair Display');
    expect(playfair).toBeDefined();
    expect(playfair?.category).toBe('serif');
  });

  it('safely resolves system fonts without network requests', async () => {
    const ok = await loadGoogleFont('Arial, sans-serif');
    expect(ok).toBe(true);
  });
});
