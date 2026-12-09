import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { RecentFiles } from './RecentFiles';
import {
  READY_TEMPLATES,
  ReadyTemplate,
  clearTemplateThumbnailCache,
  renderTemplateThumbnailDataUrl,
} from '../../core/templates';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { Download, FolderOpen, Globe, Image as ImageIcon, LayoutTemplate, Plus, SquarePlus, Upload } from 'lucide-react';

interface WelcomeScreenProps {
  onOpenFile?: () => void;
  onFileSelect?: (file: File) => void;
  onOpenUrl?: (url: string) => void;
}

interface Preset {
  name: string;
  width: number;
  height: number;
}

const PRESET_GROUPS: { name: string; items: Preset[] }[] = [
  {
    name: 'Social media',
    items: [
      { name: 'Instagram post', width: 1080, height: 1080 },
      { name: 'Instagram story or reel', width: 1080, height: 1920 },
      { name: 'YouTube thumbnail', width: 1280, height: 720 },
      { name: 'X (Twitter) banner', width: 1500, height: 500 },
    ],
  },
  {
    name: 'Screen',
    items: [
      { name: 'Full HD', width: 1920, height: 1080 },
      { name: '2K QHD', width: 2560, height: 1440 },
      { name: '4K UHD', width: 3840, height: 2160 },
      { name: 'Phone screen', width: 1170, height: 2532 },
    ],
  },
  {
    name: 'Print, 300 DPI',
    items: [
      { name: 'A4', width: 2480, height: 3508 },
      { name: 'US Letter', width: 2550, height: 3300 },
    ],
  },
];

const FILE_ACCEPT = 'image/*,.psd,.json,.photoeditooo';

/** Size of a box drawn at the preset's real aspect ratio, fitted inside max × max. */
const thumbSize = (w: number, h: number, max = 40) => ({
  width: w >= h ? max : Math.round((max * w) / h),
  height: h >= w ? max : Math.round((max * h) / w),
});

const actionClass =
  'group/act min-h-12 w-full flex items-center gap-3 px-4 rounded-md border text-left text-[15px] font-medium transition-[background-color,border-color,transform,box-shadow,filter] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.985] cursor-pointer touch-manipulation';
const secondaryAction = `${actionClass} border-pea-border bg-pea-dark text-pea-bright hover:bg-pea-hover hover:border-pea-active`;

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenFile, onFileSelect }) => {
  const {
    openModal,
    initDocument,
    loadSampleProject,
    isDirty,
    requestDiscardConfirmation,
    hasDocument,
    document: doc,
  } = useEditorStore();
  const [isDragging, setIsDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => isMobileOrTouchDevice());
  const [groupIdx, setGroupIdx] = useState(0);
  const [templateThumbs, setTemplateThumbs] = useState<Record<string, string>>({});
  const { canInstall, promptInstall } = usePwaInstall();

  useEffect(() => {
    const handleResize = () => setIsMobile(isMobileOrTouchDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const buildThumbs = () => {
      const next: Record<string, string> = {};
      for (const tpl of READY_TEMPLATES) {
        const url = renderTemplateThumbnailDataUrl(tpl);
        if (url) next[tpl.id] = url;
      }
      setTemplateThumbs(next);
    };

    buildThumbs();

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts && document.fonts.status !== 'loaded') {
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        clearTemplateThumbnailCache();
        buildThumbs();
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSafeSampleLoad = () => {
    if (hasDocument && isDirty) {
      requestDiscardConfirmation(
        () => loadSampleProject(),
        `"${doc.name}" has unsaved changes. Opening the sample image replaces it.`,
        'Open sample image'
      );
    } else {
      loadSampleProject();
    }
  };

  const handleSafePresetSelect = (preset: Preset) => {
    const doInit = () => {
      initDocument({
        name: preset.name.toLowerCase().replace(/[\s/()]+/g, '-').replace(/-+$/, ''),
        width: preset.width,
        height: preset.height,
        fillWhite: true,
      });
    };

    if (hasDocument && isDirty) {
      requestDiscardConfirmation(
        doInit,
        `"${doc.name}" has unsaved changes. Starting a new canvas replaces it.`,
        'Start new canvas'
      );
    } else {
      doInit();
    }
  };

  const handleTemplateSelect = (tpl: ReadyTemplate) => {
    const doLoad = () => {
      initDocument({
        name: tpl.name.toLowerCase().replace(/[\s/()"]+/g, '-').replace(/-+$/, ''),
        width: tpl.width,
        height: tpl.height,
        fillWhite: false,
      });
      const built = tpl.buildLayers();
      const topId = built[built.length - 1]?.id || '';
      const st = useEditorStore.getState();
      useEditorStore.setState({
        layers: built,
        activeLayerId: topId,
        selectedLayerIds: topId ? [topId] : [],
      });
      st.pushHistory(`Template: ${tpl.name}`);
      st.fitToScreen();
    };

    if (hasDocument && isDirty) {
      requestDiscardConfirmation(
        doLoad,
        `"${doc.name}" has unsaved changes. Opening "${tpl.name}" replaces it.`,
        'Open template'
      );
    } else {
      doLoad();
    }
  };

  const fileInput = (label: string) => (
    <input
      type="file"
      accept={isMobile ? undefined : FILE_ACCEPT}
      aria-label={label}
      tabIndex={-1}
      onChange={(e) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        try {
          onFileSelect?.(file);
        } finally {
          input.value = '';
        }
      }}
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
    />
  );

  const openLabel = isMobile ? 'Open from device' : 'Open from computer';
  const group = PRESET_GROUPS[groupIdx];

  return (
    <div className="flex-1 overflow-y-auto bg-pea-darker text-pea-text select-none custom-scrollbar">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-16 flex flex-col gap-10 sm:gap-14">
        <div className="flex flex-wrap gap-8 sm:gap-10 items-stretch">
          {/* Actions */}
          <section className="animate-welcome-in flex-[1_1_300px] lg:max-w-[380px] flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <PhotoeditoooLogo size="lg" />
              <h1 className="m-0 text-2xl sm:text-[30px] leading-tight font-semibold tracking-tight text-pea-bright">
                Open an image or start a new canvas
              </h1>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => openModal('new-doc')}
                title="Choose a size and background, then start editing"
                className={`${actionClass} border-pea-accent bg-pea-accent text-white hover:bg-pea-accentHover hover:border-pea-accentHover`}
              >
                <SquarePlus size={18} aria-hidden="true" />
                <span className="flex-1">New project</span>
                {!isMobile && <span className="text-[13px] font-normal text-white/75">Ctrl+N</span>}
              </button>

              <label
                role="button"
                tabIndex={0}
                title="Open an image, a PSD or a saved project"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenFile?.();
                  }
                }}
                className={`${secondaryAction} relative overflow-hidden`}
              >
                {fileInput(openLabel)}
                <FolderOpen size={18} className="text-pea-text pointer-events-none" aria-hidden="true" />
                <span className="flex-1 pointer-events-none">{openLabel}</span>
                {!isMobile && (
                  <span className="text-[13px] font-normal text-pea-muted pointer-events-none">Ctrl+O</span>
                )}
              </label>

              <button
                type="button"
                onPointerDown={() => void import('../modals/OpenUrlModal')}
                onClick={() => openModal('open-url')}
                title="Paste a link to an image on the web"
                className={secondaryAction}
              >
                <Globe size={18} className="text-pea-text" aria-hidden="true" />
                <span className="flex-1">Open from URL</span>
              </button>

              <button
                type="button"
                onPointerDown={() => void import('../modals/StockPhotosModal')}
                onClick={() => openModal('stock-photos')}
                title="Pick a photo from the built-in library"
                className={secondaryAction}
              >
                <ImageIcon size={18} className="text-pea-text" aria-hidden="true" />
                <span className="flex-1">Browse stock photos</span>
              </button>

              <button
                type="button"
                onClick={handleSafeSampleLoad}
                title="Try the editor with a ready-made image"
                className={secondaryAction}
              >
                <LayoutTemplate size={18} className="text-pea-text" aria-hidden="true" />
                <span className="flex-1">Open sample image</span>
              </button>

              {canInstall && (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  title="Install PhotoEditooo on your device for offline use"
                  className={secondaryAction}
                >
                  <Download size={18} className="text-pea-accent" aria-hidden="true" />
                  <span className="flex-1">Install app</span>
                </button>
              )}
            </div>
          </section>

          {/* Drop area, drawn as an empty document on the transparency grid */}
          {!isMobile && (
            <div
              onClick={onOpenFile}
              onDragEnter={() => setIsDragging(true)}
              onDragOver={() => !isDragging && setIsDragging(true)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
              }}
              onDrop={() => setIsDragging(false)}
              className={`group animate-welcome-in relative flex-[999_1_480px] min-w-0 min-h-[360px] flex items-center justify-center rounded-md cursor-pointer [animation-delay:120ms] transition-shadow duration-300 ${
                isDragging ? 'drop-active' : ''
              }`}
              style={{
                backgroundColor: '#151722',
                backgroundImage:
                  'linear-gradient(45deg, #1b1d2a 25%, transparent 25%, transparent 75%, #1b1d2a 75%), linear-gradient(45deg, #1b1d2a 25%, transparent 25%, transparent 75%, #1b1d2a 75%)',
                backgroundSize: '24px 24px',
                backgroundPosition: '0 0, 12px 12px',
              }}
            >
              <svg aria-hidden="true" className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
                <rect x="0.5" y="0.5" fill="none" stroke="#33364e" style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }} />
                <rect
                  className="drop-ants"
                  x="0.5"
                  y="0.5"
                  fill="none"
                  stroke="#f3f4f6"
                  strokeDasharray="4 4"
                  style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }}
                />
              </svg>
              {(['-left-1 -top-1', '-right-1 -top-1', '-left-1 -bottom-1', '-right-1 -bottom-1'] as const).map((pos) => (
                <span
                  key={pos}
                  aria-hidden="true"
                  className={`absolute ${pos} w-[7px] h-[7px] border transition-colors duration-200 ${
                    isDragging
                      ? 'bg-pea-accent border-pea-accent'
                      : 'bg-pea-dark border-[#5b5f7d] group-hover:bg-pea-accent group-hover:border-pea-accent'
                  }`}
                />
              ))}

              <div className="relative flex flex-col items-center gap-1.5 max-w-[380px] px-8 py-7 text-center bg-pea-darker border border-pea-border rounded-md pointer-events-none">
                <Upload size={28} className="text-pea-accentHover mb-1.5" aria-hidden="true" />
                {isDragging ? (
                  <>
                    <span className="text-[17px] font-semibold text-pea-bright">Release to open</span>
                    <span className="text-sm text-pea-text">Each file opens in its own tab.</span>
                  </>
                ) : (
                  <>
                    <span className="text-[17px] font-semibold text-pea-bright">Drop a file here to open it</span>
                    <span className="text-sm text-pea-text">
                      or click to choose one. You can also paste an image or an image link with Ctrl+V.
                    </span>
                  </>
                )}
                <span className="text-[13px] text-pea-muted mt-2">
                  Opens PSD, PNG, JPG, WEBP and SVG files, and PhotoEditooo projects.
                </span>
              </div>
            </div>
          )}
        </div>

        <RecentFiles />

        {/* Ready-made editable templates */}
        <section className="animate-welcome-in flex flex-col gap-4 [animation-delay:150ms]">
          <div className="border-b border-pea-border pb-3.5">
            <h2 className="m-0 text-lg sm:text-xl font-semibold text-pea-bright">Start from a template</h2>
            <p className="mt-0.5 text-sm text-pea-muted">
              Ready-made layouts with editable text and layered backgrounds.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {READY_TEMPLATES.map((tpl) => {
              const thumbUrl = templateThumbs[tpl.id];
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateSelect(tpl)}
                  className="group/tpl flex flex-col overflow-hidden rounded-md border border-pea-border bg-pea-dark text-left transition-[background-color,border-color,transform] duration-200 hover:bg-pea-panel hover:border-pea-active active:scale-[0.99] cursor-pointer"
                >
                  <div
                    className="h-40 w-full flex items-center justify-center p-3.5 bg-pea-darkest border-b border-pea-border/70 overflow-hidden"
                    style={{
                      backgroundImage: 'radial-gradient(rgb(255 255 255 / 0.045) 1px, transparent 1px)',
                      backgroundSize: '14px 14px',
                    }}
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={`${tpl.name} preview`}
                        draggable={false}
                        className="max-w-full max-h-full w-auto h-auto object-contain rounded-[2px] border border-white/12 shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover/tpl:scale-[1.02]"
                      />
                    ) : (
                      <div
                        className="w-full h-full rounded-[2px] border border-white/10"
                        style={{ background: tpl.previewGradient }}
                      />
                    )}
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium text-pea-bright leading-snug truncate">{tpl.name}</span>
                      <span className="text-ui-xs text-pea-muted tabular-nums">
                        {tpl.width} × {tpl.height} px · {tpl.previewBadge}
                      </span>
                    </div>
                    <span className="text-ui-xs text-pea-muted shrink-0">{tpl.category}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Presets */}
        <section className="animate-welcome-in flex flex-col gap-4 [animation-delay:180ms]">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-pea-border">
            <div className="pb-3.5">
              <h2 className="m-0 text-lg sm:text-xl font-semibold text-pea-bright">New canvas from a preset</h2>
              <p className="mt-0.5 text-sm text-pea-muted">
                Click a size to start a blank canvas. You can change it later in Image &gt; Canvas Size.
              </p>
            </div>
            <div role="tablist" aria-label="Preset groups" className="flex flex-wrap gap-1">
              {PRESET_GROUPS.map((g, i) => (
                <button
                  key={g.name}
                  type="button"
                  role="tab"
                  aria-selected={i === groupIdx}
                  onClick={() => setGroupIdx(i)}
                  className={`min-h-11 px-3.5 -mb-px border-b-2 text-sm font-medium transition-colors duration-150 cursor-pointer ${
                    i === groupIdx
                      ? 'border-pea-accent text-pea-bright'
                      : 'border-transparent text-pea-muted hover:text-pea-bright'
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          <div key={group.name} role="tabpanel" aria-label={group.name} className="animate-welcome-in grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5 [animation-duration:300ms]">
            {group.items.map((preset) => {
              const t = thumbSize(preset.width, preset.height);
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleSafePresetSelect(preset)}
                  className="group/size min-h-[76px] flex items-center gap-3.5 px-3.5 py-3 rounded-md border border-pea-border bg-pea-dark text-left transition-[background-color,border-color,transform,box-shadow] duration-200 hover:bg-pea-panel hover:border-pea-active hover:-translate-y-0.5 active:scale-[0.985] cursor-pointer"
                >
                  <span aria-hidden="true" className="w-12 h-12 flex-none flex items-center justify-center">
                    <span
                      className="block box-border rounded-[2px] border-[1.5px] border-[#6b7080] bg-pea-hover transition-colors duration-150 group-hover/size:border-pea-accent"
                      style={t}
                    />
                  </span>
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-sm font-medium text-pea-bright leading-snug">{preset.name}</span>
                    <span className="text-[13px] text-pea-muted tabular-nums">
                      {preset.width} × {preset.height} px
                    </span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => openModal('new-doc')}
              className="min-h-[76px] flex items-center gap-3.5 px-3.5 py-3 rounded-md border border-dashed border-pea-active bg-transparent text-left transition-[background-color,transform] duration-150 hover:bg-pea-panel active:scale-[0.985] cursor-pointer"
            >
              <span aria-hidden="true" className="w-12 h-12 flex-none flex items-center justify-center">
                <Plus size={22} className="text-pea-text" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-pea-bright">Custom size</span>
                <span className="text-[13px] text-pea-muted">Set width and height</span>
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
