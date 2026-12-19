import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import type { SavedSelection } from '../../store/editorStoreTypes';
import { Eye, EyeOff, Plus, RotateCcw, SquareDashed, Trash2 } from 'lucide-react';
import { SelectionMask } from '../../core/SelectionMask';
import { createCanvas } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';

interface ChannelDef {
  id: 'rgb' | 'red' | 'green' | 'blue';
  name: string;
  shortcut: string;
}

const CHANNELS: ChannelDef[] = [
  { id: 'rgb', name: 'RGB', shortcut: 'Ctrl+2' },
  { id: 'red', name: 'Red', shortcut: 'Ctrl+3' },
  { id: 'green', name: 'Green', shortcut: 'Ctrl+4' },
  { id: 'blue', name: 'Blue', shortcut: 'Ctrl+5' },
];

const ChannelThumbnail: React.FC<{ channelId: 'rgb' | 'red' | 'green' | 'blue' }> = ({ channelId }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layers = useEditorStore((s) => s.layers);
  const docWidth = useEditorStore((s) => s.document.width);
  const docHeight = useEditorStore((s) => s.document.height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Checkerboard
    for (let x = 0; x < canvas.width; x += 4) {
      for (let y = 0; y < canvas.height; y += 4) {
        ctx.fillStyle = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0 ? '#1f2127' : '#2b2d35';
        ctx.fillRect(x, y, 4, 4);
      }
    }

    // Composite visible layers onto thumbnail
    for (const l of layers) {
      if (!l.visible) continue;
      try {
        ctx.drawImage(l.canvas, 0, 0, canvas.width, canvas.height);
      } catch {
        // Safe fallback
      }
    }

    if (channelId !== 'rgb') {
      try {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        const chIndex = channelId === 'red' ? 0 : channelId === 'green' ? 1 : 2;
        for (let i = 0; i < d.length; i += 4) {
          const val = d[i + chIndex];
          d[i] = val;
          d[i + 1] = val;
          d[i + 2] = val;
        }
        ctx.putImageData(imgData, 0, 0);
      } catch {
        // Cross-origin fallback
      }
    }
  }, [layers, channelId, docWidth, docHeight]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={22}
      className="border border-pea-border rounded-2xs mr-2.5 bg-pea-darkest pointer-events-none"
    />
  );
};

const AlphaChannelThumbnail: React.FC<{ channel: SavedSelection }> = ({ channel }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tw = canvas.width;
    const th = canvas.height;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, tw, th);

    try {
      const img = ctx.createImageData(tw, th);
      const d = img.data;
      const sx = channel.width / Math.max(1, tw);
      const sy = channel.height / Math.max(1, th);
      for (let y = 0; y < th; y++) {
        const srcY = Math.min(channel.height - 1, Math.floor(y * sy));
        for (let x = 0; x < tw; x++) {
          const srcX = Math.min(channel.width - 1, Math.floor(x * sx));
          const val = channel.mask[srcY * channel.width + srcX] ?? 0;
          const idx = (y * tw + x) * 4;
          d[idx] = val;
          d[idx + 1] = val;
          d[idx + 2] = val;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch {
      // Safe fallback in headless mocks
    }
  }, [channel]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={22}
      className="border border-pea-border rounded-2xs mr-2.5 bg-black pointer-events-none shrink-0"
    />
  );
};

export const ChannelsPanel: React.FC = () => {
  const activeChannel = useEditorStore((s) => s.activeChannel);
  const setActiveChannel = useEditorStore((s) => s.setActiveChannel);
  const layers = useEditorStore((s) => s.layers);
  const document = useEditorStore((s) => s.document);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const savedSelections = useEditorStore((s) => s.savedSelections);
  const saveSelection = useEditorStore((s) => s.saveSelection);
  const loadSelection = useEditorStore((s) => s.loadSelection);
  const deleteSavedSelection = useEditorStore((s) => s.deleteSavedSelection);
  const selectionMask = useEditorStore((s) => s.selectionMask);
  const openPromptModal = useEditorStore((s) => s.openPromptModal);

  const hasSelection = Boolean(selectionMask?.hasSelection());

  const handleLoadChannelAsSelection = () => {
    const mask = new SelectionMask();
    const canvas = createCanvas(document.width, document.height);
    const mctx = canvas.getContext('2d');
    if (!mctx) return;

    for (const l of layers) {
      if (l.visible) {
        mctx.drawImage(l.canvas, l.x, l.y);
      }
    }

    try {
      const imgData = mctx.getImageData(0, 0, document.width, document.height);
      const d = imgData.data;
      const chIdx = activeChannel === 'red' ? 0 : activeChannel === 'green' ? 1 : activeChannel === 'blue' ? 2 : -1;
      const maskData = new Uint8Array(document.width * document.height);

      for (let i = 0; i < d.length; i += 4) {
        const lum = chIdx >= 0 ? d[i + chIdx] : Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        maskData[i / 4] = lum > 128 ? 255 : 0;
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = lum;
      }
      mctx.putImageData(imgData, 0, 0);
      mask.setMask({ x: 0, y: 0, width: document.width, height: document.height }, maskData, canvas);
      useEditorStore.setState({ selectionMask: mask });
      pushHistory('Channel to selection');
    } catch {
      // Ignore in mock environment
    }
  };

  const handleCreateAlphaChannel = () => {
    if (!hasSelection) {
      notify('Make a selection first to save it as an Alpha channel', 'info');
      return;
    }
    openPromptModal({
      title: 'New Alpha channel',
      label: 'Channel name:',
      defaultValue: `Alpha ${savedSelections.length + 1}`,
      confirmText: 'Save',
      onConfirm: (name) => {
        const ok = saveSelection(name.trim() || `Alpha ${savedSelections.length + 1}`);
        if (ok) {
          notify(`Saved Alpha channel "${name.trim() || `Alpha ${savedSelections.length + 1}`}"`, 'success');
        }
      },
    });
  };

  return (
    <div className="flex flex-col h-full bg-pea-panel select-none text-xs text-pea-text">
      {/* Channels List */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/40">
        {CHANNELS.map((ch) => {
          const isSelected = activeChannel === ch.id;
          return (
            <div
              key={ch.id}
              data-testid={`channel-row-${ch.id}`}
              onClick={() => setActiveChannel(ch.id)}
              className={`flex items-center px-3 py-1.5 cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-pea-accent/20 border-l-2 border-l-pea-accent text-pea-bright font-medium'
                  : 'hover:bg-pea-hover'
              }`}
            >
              <button
                type="button"
                aria-label={`${isSelected ? 'Show all channels' : `Solo ${ch.name} channel`}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveChannel(isSelected ? 'rgb' : ch.id);
                }}
                className="mr-2 text-pea-text/80 hover:text-pea-bright p-0.5 cursor-pointer"
                title="Show or hide this channel"
              >
                {isSelected || activeChannel === 'rgb' ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>

              <ChannelThumbnail channelId={ch.id} />

              <div className="flex-1 flex items-center justify-between">
                <span className="text-ui-sm">{ch.name}</span>
                <span className="text-ui-xs text-pea-text/50 font-mono">{ch.shortcut}</span>
              </div>
            </div>
          );
        })}

        {/* Alpha Channels (Saved Selections) */}
        <div className="px-3 py-1 bg-pea-darker/60 text-ui-xs uppercase tracking-wider text-pea-text/60 flex items-center justify-between">
          <span>Alpha channels</span>
          <span className="font-mono">{savedSelections.length}</span>
        </div>

        {savedSelections.length === 0 ? (
          <div className="px-3 py-3 text-ui-xs text-pea-text/50 text-center">
            Select an area and click <span className="text-pea-bright font-medium">+</span> to save an Alpha channel.
          </div>
        ) : (
          savedSelections.map((ch) => (
            <div
              key={ch.id}
              data-testid={`alpha-channel-row-${ch.id}`}
              onDoubleClick={() => {
                if (loadSelection(ch.id)) {
                  notify(`Loaded "${ch.name}" as selection`, 'success');
                }
              }}
              className="flex items-center px-3 py-1.5 hover:bg-pea-hover transition-colors"
            >
              <AlphaChannelThumbnail channel={ch} />
              <span className="flex-1 min-w-0 truncate text-ui-sm text-pea-bright">{ch.name}</span>
              <button
                type="button"
                aria-label={`Load ${ch.name} as selection`}
                title="Load as selection"
                onClick={() => {
                  if (loadSelection(ch.id)) {
                    notify(`Loaded "${ch.name}" as selection`, 'success');
                  }
                }}
                className="p-1 text-pea-text/70 hover:text-pea-accent hover:bg-pea-active rounded cursor-pointer"
              >
                <SquareDashed size={12} />
              </button>
              <button
                type="button"
                aria-label={`Delete ${ch.name}`}
                title="Delete Alpha channel"
                onClick={() => {
                  deleteSavedSelection(ch.id);
                  notify(`Deleted Alpha channel "${ch.name}"`, 'info');
                }}
                className="p-1 text-pea-text/60 hover:text-red-400 hover:bg-pea-active rounded cursor-pointer"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-pea-darker border-t border-pea-border text-pea-text">
        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={handleLoadChannelAsSelection}
            title="Load active channel as selection"
            aria-label="Load active channel as selection"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors cursor-pointer"
          >
            <SquareDashed size={13} />
          </button>
          <button
            type="button"
            onClick={handleCreateAlphaChannel}
            title="Save selection as Alpha channel"
            aria-label="Save selection as Alpha channel"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors cursor-pointer"
          >
            <Plus size={13} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveChannel('rgb')}
          title="Reset to composite RGB"
          aria-label="Reset to composite RGB"
          className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors cursor-pointer"
        >
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  );
};
