import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { RecentFiles } from './RecentFiles';
import { CloudProjects } from './CloudProjects';
import { READY_TEMPLATES, ReadyTemplate, loadTemplateAssets } from '../../core/templates';
import { notify } from '../common/ToastContainer';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { IOS_INSTALL_HINT, usePwaInstall } from '../../hooks/usePwaInstall';
import { useUpdateWaiting } from '../../pwa/useUpdateWaiting';
import { applyUpdate } from '../../pwa/serviceWorkerClient';
import { aspectLabel } from '../../utils/aspectLabel';
import { SAMPLE_PROJECTS, SampleProject } from '../../core/sampleProjects';
import { openSampleProject } from './openSample';
import { IMAGE_FILE_ACCEPT } from '../../core/io/imageFormats';
import { Plus, Link2, Images, Download, RefreshCw, type LucideIcon } from 'lucide-react';
import { APP_NAME } from '../../config/appInfo';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { BeforeAfter } from './BeforeAfter';
import { GalleryCard } from './GalleryCard';
import { HomeFooter } from './HomeFooter';
import { useThumbnails } from './useThumbnails';
import { useIsPhone } from '../../hooks/useIsPhone';
import { StartBar, StartTiles } from '../phone/PhoneHero';
import type { StartAction } from '../phone/phoneStart';

interface WelcomeScreenProps {
  onOpenFile?: () => void;
  onFileSelect?: (file: File, start?: StartAction) => void;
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

/** The project shown before and after editing at the top; its pictures are in assets/start. */
const HERO_SAMPLE = SAMPLE_PROJECTS.find((s) => s.id === 'sample-neon-night') ?? SAMPLE_PROJECTS[0];

/** Every card with a drawn picture, samples first because they are higher on the page. */
const CARDS: readonly ReadyTemplate[] = [...SAMPLE_PROJECTS, ...READY_TEMPLATES];

const actionClass =
  'min-h-12 w-full flex items-center justify-center px-4 border text-ui-lg font-semibold cursor-pointer touch-manipulation';
const linkAction =
  'min-h-11 text-ui-md text-pea-text underline underline-offset-4 decoration-pea-border hover:text-pea-bright hover:decoration-pea-bright cursor-pointer touch-manipulation';
const presetClass = 'group/size flex flex-col gap-2 text-left cursor-pointer touch-manipulation';
const presetStage =
  'flex h-32 w-full items-center justify-center rounded-lg bg-pea-hover/60 outline-pea-bright group-hover/size:outline-2';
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
  const isPhone = useIsPhone();

  useEffect(() => {
    const handleResize = () => setIsMobile(isMobileOrTouchDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const samplesBusy = openingSampleId !== null || openingTemplateId !== null;

  const handleSafeSampleLoad = (sample: SampleProject) => {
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
        name: preset.name
          .toLowerCase()
          .replace(/[\s/()]+/g, '-')
          .replace(/-+$/, ''),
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
        name: tpl.name
          .toLowerCase()
          .replace(/[\s/()"]+/g, '-')
          .replace(/-+$/, ''),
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

  const links = (
    <div className="mt-2 flex flex-wrap gap-x-5">
      <button
        type="button"
        onPointerDown={() => void import('../modals/OpenUrlModal')}
        onClick={() => openModal('open-url')}
        title="Paste a link to an image on the web"
        className={linkAction}
      >
        Open from URL
      </button>
      <button
        type="button"
        onPointerDown={() => void import('../modals/StockPhotosModal')}
        onClick={() => openModal('stock-photos')}
        title="Pick a photo from the built-in library"
        className={linkAction}
      >
        Browse stock photos
      </button>
      {canInstall && (
        <button
          type="button"
          onClick={() => void promptInstall()}
          title="Install PhotoEditooo on your device for offline use"
          className={linkAction}
        >
          Install app
        </button>
      )}
      {showIosHint && (
        <button
          type="button"
          onClick={() => notify(IOS_INSTALL_HINT, 'info', 7000)}
          title="Add PhotoEditooo to your Home Screen for offline use"
          className={linkAction}
        >
          Add to Home Screen
        </button>
      )}
      {updateWaiting && (
        <button
          type="button"
          onClick={() => applyUpdate()}
          title="A newer version of PhotoEditooo has downloaded. Reload to use it."
          className={linkAction}
        >
          Update to the new version
        </button>
      )}
    </div>
  );
  // Phones: the other ways to start, as buttons next to each other right under the heading.
  const startLinks: { label: string; icon: LucideIcon; run: () => void }[] = [
    { label: 'Open from URL', icon: Link2, run: () => openModal('open-url') },
    { label: 'Browse stock photos', icon: Images, run: () => openModal('stock-photos') },
    ...(canInstall ? [{ label: 'Install app', icon: Download, run: () => void promptInstall() }] : []),
    ...(showIosHint
      ? [{ label: 'Add to Home Screen', icon: Download, run: () => notify(IOS_INSTALL_HINT, 'info', 7000) }]
      : []),
    ...(updateWaiting ? [{ label: 'Update to the new version', icon: RefreshCw, run: () => applyUpdate() }] : []),
  ];
  const startButtons = (
    <div className="mt-5 grid auto-cols-fr grid-flow-col gap-2">
      {startLinks.map(({ label, icon: Icon, run }) => (
        <button
          key={label}
          type="button"
          onClick={run}
          className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-lg border border-pea-border bg-pea-panel px-2 py-2.5 text-center text-ui-base font-medium leading-tight text-pea-bright cursor-pointer touch-manipulation active:bg-pea-hover"
        >
          <Icon size={20} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
  const fileTypes = (
    <p className="m-0 mt-4 text-ui-base text-pea-muted">
      {!isMobile && 'Or drop a file anywhere on this page, or paste one with Ctrl+V. '}
      Opens PSD, PNG, JPG, WEBP, AVIF, SVG, HEIC, TIFF, camera RAW and PDF files, and PhotoEditooo
      projects.
    </p>
  );
  const beforeAfter = (
    <BeforeAfter
      opening={openingSampleId === HERO_SAMPLE.id}
      disabled={samplesBusy}
      onOpen={() => handleSafeSampleLoad(HERO_SAMPLE)}
      layerCount={HERO_SAMPLE.layerCount}
    />
  );

  const openLabel = isMobile ? 'Open from device' : 'Open from computer';
  const group = PRESET_GROUPS[groupIdx];
  const { categories } = TEMPLATE_GROUPS[templateGroup];
  const templates = categories
    ? READY_TEMPLATES.filter((t) => categories.includes(t.category))
    : READY_TEMPLATES;

  return (
    <div
      onDragEnter={() => setIsDragging(true)}
      onDragOver={() => !isDragging && setIsDragging(true)}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={() => setIsDragging(false)}
      className="relative flex-1 min-h-0 flex flex-col bg-pea-panel text-pea-text select-none"
    >
      {/* A file can be dropped anywhere on the page. */}
      {isDragging && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-pea-darkest/85 outline-2 outline-dashed outline-pea-bright -outline-offset-14 text-center pointer-events-none">
          <span className={headingClass}>Release to open</span>
          <span className="text-ui-md">Each file opens in its own tab.</span>
        </div>
      )}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-8 md:pt-12 pb-10 flex flex-col gap-12 sm:gap-16">
          {isPhone ? (
            <>
              <section>
                {beforeAfter}
                <h1 className="m-0 mt-5 text-[34px] leading-[1.05] font-semibold text-pea-bright text-balance">
                  Make your photos look their best
                </h1>
                <p className="m-0 mt-3 text-ui-lg text-pea-muted">
                  No ads. Your photos stay on this device, and the editor works offline.
                </p>
                {startButtons}
              </section>
              <StartTiles onPick={(file, action) => onFileSelect?.(file, action)} />
            </>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-8 lg:gap-12">
              <section>
                <p className="m-0 mb-4 text-ui-lg font-semibold text-pea-muted">{APP_NAME}</p>
                <h1 className="m-0 text-[30px] sm:text-[40px] leading-[1.08] font-semibold text-pea-bright text-balance">
                  Open an image or start a new canvas
                </h1>
                <p className="m-0 mt-3 text-ui-lg text-pea-muted">
                  No ads. Your photos stay on this device, and the editor works offline.
                </p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    role="button"
                    tabIndex={0}
                    title="Open an image, a PSD or a saved project (Ctrl+O)"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenFile?.();
                      }
                    }}
                    className={`${actionClass} relative overflow-hidden border-pea-accent bg-pea-accent text-pea-onAccent hover:bg-pea-accentHover`}
                  >
                    {fileInput(openLabel)}
                    <span className="pointer-events-none">{openLabel}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => openModal('new-doc')}
                    title="Choose a size and background, then start editing (Ctrl+N)"
                    className={`${actionClass} border-pea-border text-pea-bright hover:border-pea-bright`}
                  >
                    New project
                  </button>
                </div>

                {links}
                {fileTypes}
              </section>

              {beforeAfter}
            </div>
          )}

          <CloudProjects />
          <RecentFiles />

          {/* Finished, layered sample projects */}
          <section className="flex flex-col gap-4" aria-labelledby="samples-heading">
            <div>
              <h2 id="samples-heading" className={headingClass}>
                Try a sample project
              </h2>
              <p className={subheadingClass}>
                Finished edits with real layers. Open one and change anything.
              </p>
            </div>
            <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4 list-none m-0 p-0 max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 no-scrollbar">
              {SAMPLE_PROJECTS.map((sample) => (
                <li key={sample.id} className="min-w-0 max-md:w-[72%] max-md:shrink-0 max-md:snap-start">
                  <GalleryCard
                    name={sample.name}
                    detail={sample.features}
                    thumbUrl={thumbs[sample.id]}
                    shape="3 / 2"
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
                <p className={subheadingClass}>
                  Ready-made layouts with editable text and layered backgrounds.
                </p>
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
              className="columns-2 md:columns-3 lg:columns-4 gap-3 sm:gap-4"
            >
              {templates.map((tpl) => (
                <GalleryCard
                  key={tpl.id}
                  name={tpl.name}
                  detail={`${tpl.width} × ${tpl.height} px`}
                  extra={(tpl.previewBadge || aspectLabel(tpl.width, tpl.height)) ?? undefined}
                  thumbUrl={thumbs[tpl.id]}
                  shape={`${tpl.width} / ${tpl.height}`}
                  className="mb-6 break-inside-avoid"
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
                  <span aria-hidden="true" className={presetStage}>
                    <span
                      className="block bg-pea-bright"
                      style={thumbSize(preset.width, preset.height, 72)}
                    />
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span className="text-ui-md font-semibold text-pea-bright">{preset.name}</span>
                    <span className="text-ui-sm text-pea-muted tabular-nums">
                      {preset.width} × {preset.height} px
                    </span>
                  </span>
                </button>
              ))}
              <button type="button" onClick={() => openModal('new-doc')} className={presetClass}>
                <span aria-hidden="true" className={presetStage}>
                  <Plus size={36} strokeWidth={1.25} className="text-pea-bright" />
                </span>
                <span className="flex flex-col">
                  <span className="text-ui-md font-semibold text-pea-bright">Custom size</span>
                  <span className="text-ui-sm text-pea-muted">Set width and height</span>
                </span>
              </button>
            </div>
          </section>

          {isPhone && (
            <section aria-label="File types">{fileTypes}</section>
          )}

          <section aria-labelledby="about-heading" className="max-w-[72ch]">
            <h2 id="about-heading" className={headingClass}>
              What {APP_NAME} is for
            </h2>
            <p className={subheadingClass}>
              {APP_NAME} is a free photo editor that runs in your browser. Use it to crop and resize pictures, correct
              light and color, remove backgrounds and unwanted objects, add text and filters, and edit PSD files with
              their layers.
            </p>
            <p className={subheadingClass}>
              Signing in with Google gives us your name, email address and profile picture. We use them only for your
              account, which opens the AI tools, more file types and cloud projects.
            </p>
          </section>

          <HomeFooter />
        </div>
      </div>
      {isPhone && <StartBar onPick={(file) => onFileSelect?.(file)} onNew={() => openModal('new-doc')} />}
    </div>
  );
};
