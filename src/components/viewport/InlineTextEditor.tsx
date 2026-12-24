import React, { useEffect, useRef, useState } from 'react';
import { Bold, Check, Italic, SlidersHorizontal, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { TextData } from '../../types/editor';

export interface InlineTextPosition {
  left: number;
  top: number;
  fontSizePx: number;
}

/**
 * Maps a text layer's document coordinates into viewport overlay pixel coordinates.
 */
export function computeInlineTextPosition(
  layerX: number,
  layerY: number,
  fontSize: number,
  panX: number,
  panY: number,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number
): InlineTextPosition {
  const rawLeft = panX + layerX * zoom;
  const rawTop = panY + layerY * zoom;
  const maxLeft = Math.max(12, viewportWidth - 220);
  const maxTop = Math.max(44, viewportHeight - 80);
  return {
    left: Math.min(maxLeft, Math.max(12, Math.round(rawLeft))),
    top: Math.min(maxTop, Math.max(44, Math.round(rawTop))),
    fontSizePx: Math.max(12, Math.min(180, Math.round(fontSize * zoom))),
  };
}

interface InlineTextEditorProps {
  layerId: string;
  viewportWidth: number;
  viewportHeight: number;
  onClose: () => void;
}

export const InlineTextEditor: React.FC<InlineTextEditorProps> = ({
  layerId,
  viewportWidth,
  viewportHeight,
  onClose,
}) => {
  const { layers, zoom, pan, pushHistory, openTextEditor } = useEditorStore();
  const layer = layers.find((l) => l.id === layerId && l.type === 'text');
  const initialRef = useRef<TextData | null>(
    layer?.textData ? { ...layer.textData } : null
  );
  const [text, setText] = useState(layer?.textData?.text ?? '');
  const [bold, setBold] = useState(Boolean(layer?.textData?.bold));
  const [italic, setItalic] = useState(Boolean(layer?.textData?.italic));
  const [color, setColor] = useState(layer?.textData?.color ?? '#ffffff');
  const [fontSize, setFontSize] = useState(layer?.textData?.fontSize ?? 48);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  if (!layer || !layer.textData) return null;

  const applyLive = (patch: Partial<TextData>) => {
    if (!layer.textData) return;
    layer.textData = { ...layer.textData, ...patch };
    layer.name = (layer.textData.text.split('\n')[0] || 'Text').slice(0, 28);
    layer.renderTextLayer();
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  };

  const handleCommit = () => {
    const orig = initialRef.current;
    const changed =
      !orig ||
      orig.text !== text ||
      Boolean(orig.bold) !== bold ||
      Boolean(orig.italic) !== italic ||
      orig.color !== color ||
      orig.fontSize !== fontSize;
    if (changed) {
      pushHistory('Edit text');
    }
    onClose();
  };

  const handleCancel = () => {
    if (initialRef.current) {
      layer.textData = { ...initialRef.current };
      layer.renderTextLayer();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    onClose();
  };

  const pos = computeInlineTextPosition(
    layer.x,
    layer.y,
    fontSize,
    pan.x,
    pan.y,
    zoom,
    viewportWidth,
    viewportHeight
  );

  const lines = Math.max(1, text.split('\n').length);

  return (
    <div
      className="absolute z-40 pointer-events-auto"
      style={{ left: pos.left, top: pos.top }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Compact floating typography bar */}
      <div className="absolute -top-9 left-0 flex items-center gap-1 px-1.5 py-1 rounded-md bg-pea-panel/95 border border-pea-border shadow-popover text-xs text-pea-bright whitespace-nowrap">
        <button
          type="button"
          title="Decrease font size"
          onClick={() => {
            const next = Math.max(8, fontSize - 4);
            setFontSize(next);
            applyLive({ fontSize: next });
          }}
          className="px-1.5 py-0.5 rounded hover:bg-pea-hover cursor-pointer font-mono"
        >
          −
        </button>
        <span className="font-mono text-ui-xs px-1 tabular-nums text-pea-accent">{fontSize}px</span>
        <button
          type="button"
          title="Increase font size"
          onClick={() => {
            const next = Math.min(400, fontSize + 4);
            setFontSize(next);
            applyLive({ fontSize: next });
          }}
          className="px-1.5 py-0.5 rounded hover:bg-pea-hover cursor-pointer font-mono"
        >
          +
        </button>

        <span className="w-px h-4 bg-pea-border mx-0.5" />

        <button
          type="button"
          title="Bold"
          aria-pressed={bold}
          onClick={() => {
            const next = !bold;
            setBold(next);
            applyLive({ bold: next });
          }}
          className={`p-1 rounded cursor-pointer ${bold ? 'bg-pea-accent text-pea-onAccent' : 'hover:bg-pea-hover'}`}
        >
          <Bold size={12} />
        </button>
        <button
          type="button"
          title="Italic"
          aria-pressed={italic}
          onClick={() => {
            const next = !italic;
            setItalic(next);
            applyLive({ italic: next });
          }}
          className={`p-1 rounded cursor-pointer ${italic ? 'bg-pea-accent text-pea-onAccent' : 'hover:bg-pea-hover'}`}
        >
          <Italic size={12} />
        </button>

        <input
          type="color"
          aria-label="Text color"
          value={color}
          onChange={(e) => {
            setColor(e.target.value);
            applyLive({ color: e.target.value });
          }}
          className="w-5 h-5 rounded cursor-pointer bg-transparent border border-pea-border"
        />

        <span className="w-px h-4 bg-pea-border mx-0.5" />

        <button
          type="button"
          title="More text styles (warp, curve, stroke)"
          onClick={() => {
            handleCommit();
            openTextEditor(layer.id);
          }}
          className="px-1.5 py-0.5 rounded hover:bg-pea-hover cursor-pointer inline-flex items-center gap-1 text-ui-xs text-pea-text hover:text-pea-bright"
        >
          <SlidersHorizontal size={11} />
          <span>Styles…</span>
        </button>

        <button
          type="button"
          title="Done (Ctrl+Enter)"
          onClick={handleCommit}
          className="p-1 rounded bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent cursor-pointer"
        >
          <Check size={12} />
        </button>
        <button
          type="button"
          title="Cancel (Esc)"
          onClick={handleCancel}
          className="p-1 rounded hover:bg-red-500/30 text-pea-text hover:text-white cursor-pointer"
        >
          <X size={12} />
        </button>
      </div>

      {/* Live editable textarea */}
      <textarea
        ref={textareaRef}
        value={text}
        rows={lines}
        aria-label="Edit text on canvas"
        onChange={(e) => {
          setText(e.target.value);
          applyLive({ text: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            handleCancel();
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.stopPropagation();
            handleCommit();
          }
        }}
        className="min-w-[180px] max-w-[70vw] px-2 py-1 rounded-xs bg-black/55 backdrop-blur-[2px] border border-pea-accent outline-hidden resize shadow-popover leading-tight"
        style={{
          fontFamily: layer.textData.fontFamily,
          fontSize: `${pos.fontSizePx}px`,
          fontWeight: bold ? 700 : 400,
          fontStyle: italic ? 'italic' : 'normal',
          color,
          textAlign: layer.textData.align || 'left',
        }}
      />
    </div>
  );
};
