import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { RecentFiles } from './RecentFiles';
import {
  READY_TEMPLATES,
  ReadyTemplate,
  loadTemplateAssets,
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
import { Plus } from 'lucide-react';
import { APP_NAME } from '../../config/appInfo';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { GalleryCard } from './GalleryCard';
import { HomeFooter } from './HomeFooter';
import { useThumbnails } from './useThumbnails';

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

/** Rows of choices above the templates, by the categories they show. */
const TEMPLATE_GROUPS: { name: string; categories?: string[] }[] = [
  { name: 'All' },
  { name: 'Social', categories: ['Social', 'Video'] },
  { name: 'Profile', categories: ['Profile', 'Print'] },
  { name: 'Products', categories: ['Commerce'] },
  { name: 'Posters', categories: ['Editorial'] },
];

/** Every card with a drawn picture, samples first because they are higher on the page. */
const CARDS: readonly ReadyTemplate[] = [...SAMPLE_PROJECTS, ...READY_TEMPLATES];

const actionClass =
  'min-h-12 w-full flex items-center justify-between gap-3 px-4 border text-left text-ui-lg font-semibold cursor-pointer touch-manipulation';
const secondaryAction = `${actionClass} border-pea-border text-pea-bright hover:border-pea-bright`;
const presetClass =
  'flex flex-col gap-4 p-4 border border-pea-border text-left hover:border-pea-bright cursor-pointer touch-manipulation';
const headingClass = 'm-0 text-[22px] leading-7 font-semibold text-pea-bright';
const subheadingClass = 'm-0 mt-0.5 text-ui-md text-pea-muted';

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenFile, onFileSelect }) => {
  const openModal = useEditorStore((state) => state.openModal);
  const initDocument = useEditorStore((state) => state.initDocument);
  const [isDragging, setIsDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => isMobileOrTouchDevice());
  const [groupIdx, setGroupIdx] = useState(0);
  const [templateGroup, setTemplateGroup] = useState(0);
  const [openingTemplateId, setOpeningTemplateId] = useState<string | null>(null);
  const thumbs = useThumbnails(CARDS);
  const [openingSampleId, setOpeningSampleId] = useState<string | null>(null);
  const { canInstall, showIosHint, promptInstall } = usePwaInstall();
  const updateWaiting = useUpdateWaiting();

  useEffect(() => {
    const handleResize = () => setIsMobile(isMobileOrTouchDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const samplesBusy = openingSampleId !== null || openingTemplateId !== null;

  const handleSafeSampleLoad = (sample: SampleProject = FEATURED_SAMPLE) => {
    if (samplesBusy) return;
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
    if (samplesBusy) return;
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
    setOpeningTemplateId(tpl.id);
    void doLoad().finally(() => setOpeningTemplateId(null));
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
  const { categories } = TEMPLATE_GROUPS[templateGroup];
  const templates = categories ? READY_TEMPLATES.filter((t) => categories.includes(t.category)) : READY_TEMPLATES;

  return (
    <div className="flex-1 overflow-y-auto bg-pea-panel text-pea-text select-none custom-scrollbar">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-8 pt-7 sm:pt-10 pb-10 flex flex-col gap-12 sm:gap-14">
        <div className="flex flex-wrap gap-8 sm:gap-10 items-stretch">
          {/* Actions */}
          <section className="flex-[1_1_300px] lg:max-w-[380px] flex flex-col gap-6">
            <div>
              <p className="m-0 mb-5 text-[22px] leading-7 font-semibold text-pea-bright">{APP_NAME}</p>
              <h1 className="m-0 text-[28px] sm:text-[34px] leading-[1.12] font-semibold text-pea-bright text-balance">
                Open an image or start a new canvas
              </h1>
              <p className="m-0 mt-2.5 text-ui-lg text-pea-muted">
                No ads. Your photos stay on this device, and the editor works offline.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openModal('new-doc')}
                title="Choose a size and background, then start editing"
                className={`${actionClass} col-span-2 border-pea-accent bg-pea-accent text-pea-onAccent hover:bg-pea-accentHover`}
              >
                <span>New project</span>
                {!isMobile && <span className="text-ui-base font-normal">Ctrl+N</span>}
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
                className={`${secondaryAction} col-span-2 relative overflow-hidden`}
              >
                {fileInput(openLabel)}
                <span className="pointer-events-none">{openLabel}</span>
                {!isMobile && (
                  <span className="text-ui-base font-normal text-pea-muted pointer-events-none">Ctrl+O</span>
                )}
              </label>

              <button
                type="button"
                onPointerDown={() => void import('../modals/OpenUrlModal')}
                onClick={() => openModal('open-url')}
                title="Paste a link to an image on the web"
                className={secondaryAction}
              >
                Open from URL
              </button>

              <button
                type="button"
                onPointerDown={() => void import('../modals/StockPhotosModal')}
                onClick={() => openModal('stock-photos')}
                title="Pick a photo from the built-in library"
                className={secondaryAction}
              >
                Stock photos
              </button>

              <button
                type="button"
                onClick={() => handleSafeSampleLoad()}
                aria-busy={openingSampleId === FEATURED_SAMPLE.id}
                title="Try the editor with a ready-made layered photo"
                className={`${secondaryAction} col-span-2`}
              >
                {openingSampleId === FEATURED_SAMPLE.id ? 'Opening sample image…' : 'Open sample image'}
              </button>

              {canInstall && (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  title="Install PhotoEditooo on your device for offline use"
                  className={`${secondaryAction} col-span-2`}
                >
                  Install app
                </button>
              )}

              {showIosHint && (
                <button
                  type="button"
                  onClick={() => notify(IOS_INSTALL_HINT, 'info', 7000)}
                  title="Add PhotoEditooo to your Home Screen for offline use"
                  className={`${secondaryAction} col-span-2`}
                >
                  Add to Home Screen
                </button>
              )}

              {updateWaiting && (
                <button
                  type="button"
                  onClick={() => applyUpdate()}
                  title="A newer version of PhotoEditooo has downloaded. Reload to use it."
                  className={`${secondaryAction} col-span-2`}
                >
                  Update to the new version
                </button>
              )}
            </div>
          </section>

          {/* Drop area, black like the space around a photo in the editor */}
          {!isMobile && (
            <div
              onClick={onOpenFile}
              onDragEnter={() => setIsDragging(true)}
              onDragOver={() => !isDragging && setIsDragging(true)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
              }}
              onDrop={() => setIsDragging(false)}
              className={`flex-[999_1_480px] min-w-0 min-h-[360px] flex items-center justify-center bg-pea-darkest cursor-pointer ${
                isDragging
                  ? 'outline-2 outline-dashed outline-pea-bright -outline-offset-10'
                  : 'border border-pea-border hover:border-pea-bright'
              }`}
            >
              <div className="flex flex-col items-center gap-2 max-w-[400px] px-8 text-center pointer-events-none">
                <span className="text-[22px] leading-7 font-semibold text-pea-bright">
                  {isDragging ? 'Release to open' : 'Drop a file here to open it'}
                </span>
                <span className="text-ui-md text-pea-text">
                  {isDragging
                    ? 'Each file opens in its own tab.'
                    : 'Or click to choose one. You can also paste an image or an image link with Ctrl+V.'}
                </span>
                <span className="mt-3 text-ui-base text-pea-muted">
                  Opens PSD, PNG, JPG, WEBP, AVIF, SVG, HEIC, TIFF, camera RAW and PDF files, and PhotoEditooo projects.
                </span>
              </div>
            </div>
          )}
        </div>

        <RecentFiles />

        {/* Finished, layered sample projects */}
        <section className="flex flex-col gap-4" aria-labelledby="samples-heading">
          <div>
            <h2 id="samples-heading" className={headingClass}>
              Try a sample project
            </h2>
            <p className={subheadingClass}>Finished edits with real layers. Open one and change anything.</p>
          </div>
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4 list-none m-0 p-0">
            {SAMPLE_PROJECTS.map((sample) => (
              <li key={sample.id} className="min-w-0">
                <GalleryCard
                  name={sample.name}
                  detail={sample.features}
                  thumbUrl={thumbs[sample.id]}
                  cover
                  coverTop={sample.height > sample.width * (2 / 3)}
                  opening={openingSampleId === sample.id}
                  disabled={samplesBusy}
                  onOpen={() => handleSafeSampleLoad(sample)}
                />
              </li>
            ))}
          </ul>
        </section>

        {/* Ready-made editable templates */}
        <section className="flex flex-col gap-4" aria-labelledby="templates-heading">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h2 id="templates-heading" className={headingClass}>
                Start from a template
              </h2>
              <p className={subheadingClass}>Ready-made layouts with editable text and layered backgrounds.</p>
            </div>
            <SegmentedTabs
              label="Template groups"
              idPrefix="template-tab"
              panelId="template-panel"
              options={TEMPLATE_GROUPS.map((g) => g.name)}
              selected={templateGroup}
              onSelect={setTemplateGroup}
            />
          </div>
          <div
            id="template-panel"
            role="tabpanel"
            aria-labelledby={`template-tab-${templateGroup}`}
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4"
          >
            {templates.map((tpl) => (
              <GalleryCard
                key={tpl.id}
                name={tpl.name}
                detail={`${tpl.width} × ${tpl.height} px`}
                extra={(tpl.previewBadge || aspectLabel(tpl.width, tpl.height)) ?? undefined}
                thumbUrl={thumbs[tpl.id]}
                opening={openingTemplateId === tpl.id}
                disabled={samplesBusy}
                onOpen={() => handleTemplateSelect(tpl)}
              />
            ))}
          </div>
        </section>

        {/* Presets */}
        <section className="flex flex-col gap-4" aria-labelledby="presets-heading">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h2 id="presets-heading" className={headingClass}>
                New canvas from a preset
              </h2>
              <p className={subheadingClass}>
                Click a size to start a blank canvas. You can change it later in Image &gt; Canvas Size.
              </p>
            </div>
            <SegmentedTabs
              label="Preset groups"
              idPrefix="preset-tab"
              panelId="preset-panel"
              options={PRESET_GROUPS.map((g) => g.name)}
              selected={groupIdx}
              onSelect={setGroupIdx}
            />
          </div>

          <div
            id="preset-panel"
            role="tabpanel"
            aria-labelledby={`preset-tab-${groupIdx}`}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4"
          >
            {group.items.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => handleSafePresetSelect(preset)}
                className={presetClass}
              >
                <span aria-hidden="true" className="h-11 flex items-center">
                  <span className="block border border-pea-muted" style={thumbSize(preset.width, preset.height, 44)} />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-ui-md font-semibold text-pea-bright">{preset.name}</span>
                  <span className="text-ui-sm text-pea-muted tabular-nums">
                    {preset.width} × {preset.height} px
                  </span>
                </span>
              </button>
            ))}
            <button type="button" onClick={() => openModal('new-doc')} className={`${presetClass} border-dashed`}>
              <span aria-hidden="true" className="h-11 flex items-center">
                <Plus size={26} strokeWidth={1.5} className="text-pea-muted" />
              </span>
              <span className="flex flex-col">
                <span className="text-ui-md font-semibold text-pea-bright">Custom size</span>
                <span className="text-ui-sm text-pea-muted">Set width and height</span>
              </span>
            </button>
          </div>
        </section>

        <HomeFooter />
      </div>
    </div>
  );
};
