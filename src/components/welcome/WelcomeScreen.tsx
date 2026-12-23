import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { RecentFiles } from './RecentFiles';
import {
  READY_TEMPLATES,
  ReadyTemplate,
  renderTemplateThumbnailDataUrl,
  loadTemplateAssets,
  loadTemplatePreview,
} from '../../core/templates';
import { notify } from '../common/ToastContainer';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { IOS_INSTALL_HINT, usePwaInstall } from '../../hooks/usePwaInstall';
import { useUpdateWaiting } from '../../pwa/useUpdateWaiting';
import { applyUpdate } from '../../pwa/serviceWorkerClient';
import { aspectLabel } from '../../utils/aspectLabel';
import { FEATURED_SAMPLE, SAMPLE_PROJECTS, SampleProject } from '../../core/sampleProjects';
import { openSampleProject } from './openSample';
import { IMAGE_FILE_ACCEPT } from '../../core/io/imageFormats';
import { TOOL_LINKS } from '../../seo/toolLinks';
import {
  Ban,
  Download,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutTemplate,
  Plus,
  RefreshCw,
  ShieldCheck,
  SquarePlus,
  Upload,
  WifiOff,
} from 'lucide-react';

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

const FILE_ACCEPT = IMAGE_FILE_ACCEPT;

/** Size of a box drawn at the preset's real aspect ratio, fitted inside max × max. */
const thumbSize = (w: number, h: number, max = 40) => ({
  width: w >= h ? max : Math.round((max * w) / h),
  height: h >= w ? max : Math.round((max * h) / w),
});

const actionClass =
  'group/act min-h-12 w-full flex items-center gap-3 px-4 rounded-md border text-left text-[15px] font-medium transition-[background-color,border-color,transform,box-shadow,filter] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.985] cursor-pointer touch-manipulation';
const secondaryAction = `${actionClass} border-pea-border bg-pea-dark text-pea-bright hover:bg-pea-hover hover:border-pea-active`;

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenFile, onFileSelect }) => {
  const openModal = useEditorStore((state) => state.openModal);
  const initDocument = useEditorStore((state) => state.initDocument);
  const [isDragging, setIsDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => isMobileOrTouchDevice());
  const [groupIdx, setGroupIdx] = useState(0);
  const [templateThumbs, setTemplateThumbs] = useState<Record<string, string>>({});
  const [sampleThumbs, setSampleThumbs] = useState<Record<string, string>>({});
  const [openingSampleId, setOpeningSampleId] = useState<string | null>(null);
  const { canInstall, showIosHint, promptInstall } = usePwaInstall();
  const updateWaiting = useUpdateWaiting();

  useEffect(() => {
    const handleResize = () => setIsMobile(isMobileOrTouchDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Each preview appears as soon as its own photo and the fonts are ready.
    for (const tpl of READY_TEMPLATES) {
      void loadTemplatePreview(tpl)
        .catch(() => undefined)
        .then(() => {
          if (cancelled) return;
          const url = renderTemplateThumbnailDataUrl(tpl);
          if (url) setTemplateThumbs((prev) => ({ ...prev, [tpl.id]: url }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    for (const sample of SAMPLE_PROJECTS) {
      void loadTemplatePreview(sample)
        .catch(() => undefined)
        .then(() => {
          if (cancelled) return;
          const url = renderTemplateThumbnailDataUrl(sample);
          if (url) setSampleThumbs((prev) => ({ ...prev, [sample.id]: url }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSafeSampleLoad = (sample: SampleProject = FEATURED_SAMPLE) => {
    if (openingSampleId) return;
    const doLoad = async () => {
      setOpeningSampleId(sample.id);
      try {
        await openSampleProject(sample);
      } finally {
        setOpeningSampleId(null);
      }
    };
    // Opens in a new tab; open documents stay as they are.
    void doLoad();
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

    // Opens in a new tab; open documents stay as they are.
    doInit();
  };

  const handleTemplateSelect = (tpl: ReadyTemplate) => {
    const doLoad = async () => {
      try {
        await loadTemplateAssets(tpl);
      } catch {
        notify('The template photo could not be loaded. Check your connection and try again.', 'warn');
        return;
      }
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

    // Opens in a new tab; open documents stay as they are.
    void doLoad();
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
              <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-pea-muted" aria-label="Why PhotoEditooo">
                <li className="inline-flex items-center gap-1.5" title="No ads anywhere in the editor">
                  <Ban size={14} className="text-pea-accent" aria-hidden="true" />
                  No ads
                </li>
                <li className="inline-flex items-center gap-1.5" title="Photos are opened and edited on this device; AI tools run here too">
                  <ShieldCheck size={14} className="text-pea-accent" aria-hidden="true" />
                  Photos stay on your device
                </li>
                <li className="inline-flex items-center gap-1.5" title="After the first visit the editor opens without internet">
                  <WifiOff size={14} className="text-pea-accent" aria-hidden="true" />
                  Works offline
                </li>
              </ul>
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
                onClick={() => handleSafeSampleLoad()}
                aria-busy={openingSampleId === FEATURED_SAMPLE.id}
                title="Try the editor with a ready-made layered photo"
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

              {showIosHint && (
                <button
                  type="button"
                  onClick={() => notify(IOS_INSTALL_HINT, 'info', 7000)}
                  title="Add PhotoEditooo to your Home Screen for offline use"
                  className={secondaryAction}
                >
                  <Download size={18} className="text-pea-accent" aria-hidden="true" />
                  <span className="flex-1">Add to Home Screen</span>
                </button>
              )}

              {updateWaiting && (
                <button
                  type="button"
                  onClick={() => applyUpdate()}
                  title="A newer version of PhotoEditooo has downloaded. Reload to use it."
                  className={secondaryAction}
                >
                  <RefreshCw size={18} className="text-pea-accent" aria-hidden="true" />
                  <span className="flex-1">Update to the new version</span>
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
                  Opens PSD, PNG, JPG, WEBP, AVIF, SVG, HEIC, TIFF, camera RAW and PDF files, and PhotoEditooo projects.
                </span>
              </div>
            </div>
          )}
        </div>

        <RecentFiles />

        {/* Finished, layered sample projects */}
        <section className="animate-welcome-in flex flex-col gap-4 [animation-delay:140ms]" aria-labelledby="samples-heading">
          <div className="border-b border-pea-border pb-3.5">
            <h2 id="samples-heading" className="m-0 text-lg sm:text-xl font-semibold text-pea-bright">
              Try a sample project
            </h2>
            <p className="mt-0.5 text-sm text-pea-muted">
              Finished edits with real layers. Open one and change anything.
            </p>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 list-none m-0 p-0">
            {SAMPLE_PROJECTS.map((sample, i) => {
              const thumbUrl = sampleThumbs[sample.id];
              const opening = openingSampleId === sample.id;
              return (
                <li
                  key={sample.id}
                  className="animate-welcome-in min-w-0"
                  style={{ animationDelay: `${160 + i * 40}ms`, animationFillMode: 'backwards' }}
                >
                  <button
                    type="button"
                    onClick={() => handleSafeSampleLoad(sample)}
                    disabled={openingSampleId !== null}
                    aria-busy={opening || !thumbUrl}
                    className="group/sample flex w-full flex-col gap-2.5 min-w-0 p-2 rounded-lg bg-pea-dark/70 border border-pea-border/75 hover:bg-pea-panel/80 hover:border-pea-accent/60 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgb(0_0_0/0.42)] active:scale-[0.98] transition-[transform,box-shadow,background-color,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] text-left cursor-pointer disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pea-accent"
                  >
                    <span
                      className="motion-zoom relative block w-full overflow-hidden rounded-md aspect-3/2"
                      style={{ backgroundColor: sample.tone }}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          decoding="async"
                          draggable={false}
                          className={`motion-zoom animate-thumb-in absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover/sample:scale-[1.05] ${
                            sample.height > sample.width * (2 / 3) ? 'object-top' : 'object-center'
                          }`}
                        />
                      ) : (
                        <span aria-hidden="true" className="skeleton-shimmer" />
                      )}
                      {opening && <span aria-hidden="true" className="skeleton-shimmer" />}
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md ring-1 ring-inset ring-white/10 transition-shadow duration-150 group-hover/sample:ring-2 group-hover/sample:ring-pea-accent group-focus-visible/sample:ring-2 group-focus-visible/sample:ring-pea-accent"
                      />
                    </span>
                    <span className="flex flex-col gap-0.5 px-1 pb-0.5 min-w-0">
                      <span className="flex items-baseline justify-between gap-2 min-w-0">
                        <span className="text-sm font-medium text-pea-bright leading-snug truncate transition-colors duration-150 group-hover/sample:text-white">
                          {opening ? `Opening ${sample.name}…` : sample.name}
                        </span>
                        <span className="shrink-0 rounded-xs bg-pea-darkest px-1.5 py-0.5 text-ui-xs font-medium text-pea-muted tabular-nums ring-1 ring-inset ring-pea-border">
                          {sample.layerCount} layers
                        </span>
                      </span>
                      <span className="text-ui-xs text-pea-muted truncate" title={sample.features}>
                        {sample.features}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Ready-made editable templates */}
        <section className="animate-welcome-in flex flex-col gap-4 [animation-delay:150ms]">
          <div className="border-b border-pea-border pb-3.5">
            <h2 className="m-0 text-lg sm:text-xl font-semibold text-pea-bright">Start from a template</h2>
            <p className="mt-0.5 text-sm text-pea-muted">
              Ready-made layouts with editable text and layered backgrounds.
            </p>
          </div>
          {/* Uniform studio grid: every template sits in a clean framed stage with full readable title. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {READY_TEMPLATES.map((tpl, i) => {
              const thumbUrl = templateThumbs[tpl.id];
              const ratioBadge = tpl.previewBadge || aspectLabel(tpl.width, tpl.height);
              const needsContainFrame =
                tpl.height >= tpl.width * 0.9 || tpl.width / tpl.height >= 2.2;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateSelect(tpl)}
                  aria-busy={!thumbUrl}
                  style={{ animationDelay: `${120 + i * 35}ms`, animationFillMode: 'backwards' }}
                  className="group/tpl animate-welcome-in flex flex-col gap-2.5 min-w-0 p-2 rounded-lg bg-pea-dark/70 border border-pea-border/75 hover:bg-pea-panel/80 hover:border-pea-accent/60 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgb(0_0_0/0.42)] active:scale-[0.98] transition-[transform,box-shadow,background-color,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pea-accent"
                >
                  <span
                    className="relative flex items-center justify-center w-full overflow-hidden rounded-md aspect-16/10 bg-pea-darkest/90"
                  >
                    {thumbUrl ? (
                      needsContainFrame ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          decoding="async"
                          draggable={false}
                          className="motion-zoom animate-thumb-in max-w-[90%] max-h-[86%] w-auto h-auto rounded-xs shadow-[0_8px_20px_rgb(0_0_0/0.55)] ring-1 ring-white/10 transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/tpl:scale-[1.06]"
                        />
                      ) : (
                        <img
                          src={thumbUrl}
                          alt=""
                          decoding="async"
                          draggable={false}
                          className="motion-zoom animate-thumb-in absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/tpl:scale-[1.06]"
                        />
                      )
                    ) : (
                      <span aria-hidden="true" className="skeleton-shimmer" />
                    )}
                    {ratioBadge && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-xs bg-black/70 backdrop-blur-xs text-ui-xs font-mono font-medium text-white/90 ring-1 ring-inset ring-white/15">
                        {ratioBadge}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-md ring-1 ring-inset ring-white/8 transition-colors duration-200 group-hover/tpl:ring-pea-accent/40"
                    />
                  </span>
                  <span className="flex flex-col gap-0.5 px-1 pb-0.5 min-w-0">
                    <span className="text-sm font-medium text-pea-bright leading-snug truncate transition-colors duration-150 group-hover/tpl:text-white">
                      {tpl.name}
                    </span>
                    <span className="text-ui-xs text-pea-muted tabular-nums truncate">
                      {tpl.width} × {tpl.height} px
                    </span>
                  </span>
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
            <div
              role="tablist"
              aria-label="Preset groups"
              className="flex flex-wrap gap-1"
              onKeyDown={(e) => {
                const count = PRESET_GROUPS.length;
                const moves: Record<string, number> = {
                  ArrowRight: (groupIdx + 1) % count,
                  ArrowLeft: (groupIdx - 1 + count) % count,
                  Home: 0,
                  End: count - 1,
                };
                const next = moves[e.key];
                if (next === undefined) return;
                e.preventDefault();
                setGroupIdx(next);
                window.document.getElementById(`preset-tab-${next}`)?.focus();
              }}
            >
              {PRESET_GROUPS.map((g, i) => (
                <button
                  key={g.name}
                  id={`preset-tab-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === groupIdx}
                  aria-controls="preset-panel"
                  tabIndex={i === groupIdx ? 0 : -1}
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

          <div
            key={group.name}
            id="preset-panel"
            role="tabpanel"
            aria-labelledby={`preset-tab-${groupIdx}`}
            className="animate-welcome-in grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5 sm:gap-3 [animation-duration:300ms]"
          >
            {group.items.map((preset) => {
              const t = thumbSize(preset.width, preset.height);
              const ratio = aspectLabel(preset.width, preset.height);
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleSafePresetSelect(preset)}
                  className="group/size card-lift min-h-[76px] flex items-center gap-3.5 px-3.5 py-3 rounded-md border border-pea-border bg-pea-dark text-left hover:bg-pea-panel hover:border-pea-active active:scale-[0.985] cursor-pointer focus-visible:outline-none"
                >
                  <span aria-hidden="true" className="w-12 h-12 flex-none flex items-center justify-center">
                    <span
                      className="block box-border rounded-[2px] border-[1.5px] border-[#6b7080] bg-pea-hover transition-colors duration-150 group-hover/size:border-pea-accent group-hover/size:bg-pea-accent/15"
                      style={t}
                    />
                  </span>
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-sm font-medium text-pea-bright leading-snug">{preset.name}</span>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-pea-muted tabular-nums">
                      <span>
                        {preset.width} × {preset.height} px
                      </span>
                      {ratio && (
                        <span className="px-1.5 rounded-xs bg-pea-hover text-ui-xs text-pea-text">{ratio}</span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => openModal('new-doc')}
              className="group/custom card-lift min-h-[76px] flex items-center gap-3.5 px-3.5 py-3 rounded-md border border-dashed border-pea-active bg-transparent text-left hover:bg-pea-panel hover:border-pea-accent active:scale-[0.985] cursor-pointer focus-visible:outline-none"
            >
              <span aria-hidden="true" className="w-12 h-12 flex-none flex items-center justify-center">
                <Plus size={22} className="text-pea-text transition-colors duration-150 group-hover/custom:text-pea-accent" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-pea-bright">Custom size</span>
                <span className="text-[13px] text-pea-muted">Set width and height</span>
              </span>
            </button>
          </div>
        </section>

        {/* Plain links to the tool guides, which also lets search engines find them. */}
        <nav aria-label="Photo tool guides" className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm text-pea-muted">
          <span>Guides:</span>
          {TOOL_LINKS.map((page) => (
            <a key={page.slug} href={`/${page.slug}`} className="min-h-11 inline-flex items-center hover:text-pea-bright underline-offset-4 hover:underline">
              {page.name}
            </a>
          ))}
          <a href="/tools" className="min-h-11 inline-flex items-center hover:text-pea-bright underline-offset-4 hover:underline">
            All tools
          </a>
        </nav>
      </div>
    </div>
  );
};
