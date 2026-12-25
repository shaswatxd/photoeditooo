import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Bandage, Blend, Contrast, Crop, Eraser, FlipHorizontal2, Focus, Grid2x2, Grid3x3, ImageDown, ImagePlus, Images,
  Layers, Maximize2, MoveDiagonal, Paintbrush, PaintBucket, Palette, PersonStanding, RotateCw, Ruler, Scaling, Scan,
  Scissors, Shapes, SlidersHorizontal, Smile, Sparkles, Square, Stamp, Sticker, SunMedium, Type, UserRound, Wand2,
  Waves, type LucideIcon,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { editPixels } from '../../store/pixelEdits';
import { runWithProgress } from '../../store/useProgressStore';
import { flipDocument, rotateDocument } from '../../core/documentTransforms';
import { ImageLoader } from '../../core/io/ImageLoader';
import { placeLayerOnCanvas } from '../../core/io/placeLayer';
import type { ToolType } from '../../types/editor';
import { safeHexColor } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';
import { AllToolsSheet } from './AllToolsSheet';
import { LooksStrip } from './LooksStrip';
import { pickPhotoLayer } from './photoLayer';
import { usePhoneStart, type StartAction } from './phoneStart';

type SectionId = 'adjust' | 'effects' | 'ai' | 'add' | 'draw';

interface PhoneAction {
  label: string;
  icon: LucideIcon;
  /** Selects this tool; the button stays lit while it is in use. */
  tool?: ToolType;
  run?: () => void;
  /** Works on a photo layer, which is picked first when something else is selected. */
  photo?: boolean;
}

const store = () => useEditorStore.getState();
const open = (modal: Parameters<ReturnType<typeof store>['openModal']>[0]) => () => store().openModal(modal);
const preset = (kind: string, name: string) => () => void editPixels({ kind: 'preset', preset: kind } as Parameters<typeof editPixels>[0], name);

/** Runs an AI command and says how it went. */
const ai = (command: () => Promise<boolean>, done: string, failed: string) => () =>
  void command().then((ok) => notify(ok ? done : failed, ok ? 'success' : 'warn'));

/** Always a new text: with one selected, the editor would open that one instead. */
function addText(): void {
  const { document: target, addTextLayer, openTextEditor } = store();
  openTextEditor(addTextLayer('Your text', Math.round(target.width * 0.1), Math.round(target.height * 0.2)));
}

const SECTIONS: { id: SectionId; label: string; icon: LucideIcon; actions: PhoneAction[] }[] = [
  {
    id: 'adjust',
    label: 'Adjust',
    icon: SlidersHorizontal,
    actions: [
      { label: 'Auto fix', icon: Wand2, photo: true, run: preset('auto-enhance', 'Auto enhance') },
      { label: 'Light & color', icon: SunMedium, photo: true, run: open('adjustments') },
      { label: 'Crop', icon: Crop, tool: 'crop' },
      { label: 'Rotate', icon: RotateCw, run: () => rotateDocument(1) },
      { label: 'Flip', icon: FlipHorizontal2, run: () => flipDocument('horizontal') },
      { label: 'Straighten', icon: Ruler, run: open('straighten') },
      { label: 'Sharpness', icon: Focus, photo: true, run: open('detail-enhance') },
      { label: 'Fix spots', icon: Bandage, photo: true, tool: 'healing' },
      { label: 'Resize', icon: Scaling, run: open('image-size') },
      { label: 'Social size', icon: Grid2x2, run: open('social-resizer') },
    ],
  },
  {
    id: 'effects',
    label: 'Effects',
    icon: Blend,
    actions: [
      { label: 'Black & white', icon: Contrast, photo: true, run: preset('grayscale', 'Black and white') },
      { label: 'Color tone', icon: Palette, photo: true, run: open('color-grading') },
      { label: 'Blur', icon: Waves, photo: true, run: () => store().openFilterGallery('gaussian-blur', { gaussianRadius: 5 }) },
      { label: 'Texture', icon: Grid3x3, run: open('textures') },
      { label: 'Reshape', icon: MoveDiagonal, photo: true, run: open('liquify') },
      { label: 'All filters', icon: Grid2x2, photo: true, run: open('filter-gallery') },
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    icon: Sparkles,
    actions: [
      {
        label: 'Remove background',
        icon: Scissors,
        photo: true,
        run: ai(() => store().removeBackground(), 'Background removed', 'No clear subject found to cut out'),
      },
      { label: 'Remove object', icon: Eraser, photo: true, tool: 'remove-object' },
      { label: 'Change background', icon: ImageDown, photo: true, run: open('background-studio') },
      {
        label: 'Blur background',
        icon: PersonStanding,
        photo: true,
        run: ai(() => store().blurBackground(10), 'Background blurred', 'No clear subject found in this photo'),
      },
      { label: 'Smooth skin', icon: Smile, photo: true, run: open('portrait-retouch') },
      { label: 'Hide faces', icon: UserRound, photo: true, run: ai(() => store().blurFaces(14), 'Faces blurred', 'No faces found in this photo') },
      { label: 'Depth blur', icon: Focus, photo: true, run: open('depth-blur') },
      { label: 'Make larger', icon: Maximize2, photo: true, run: open('smart-upscale') },
      {
        label: 'Select subject',
        icon: Scan,
        photo: true,
        run: ai(() => store().selectSubject(), 'Subject selected', 'No clear subject found to select'),
      },
    ],
  },
  {
    id: 'add',
    label: 'Add',
    icon: ImagePlus,
    actions: [
      { label: 'Text', icon: Type, run: addText },
      { label: 'Photo', icon: ImagePlus },
      { label: 'Sticker', icon: Sticker, run: open('stickers') },
      { label: 'Shape', icon: Shapes, tool: 'shape-rect' },
      { label: 'Stock photo', icon: Images, run: open('stock-photos') },
      { label: 'Watermark', icon: Stamp, run: open('watermark') },
    ],
  },
  {
    id: 'draw',
    label: 'Draw',
    icon: Paintbrush,
    actions: [
      { label: 'Brush', icon: Paintbrush, tool: 'brush' },
      { label: 'Eraser', icon: Eraser, tool: 'eraser' },
      { label: 'Color', icon: Square, run: () => store().openColorPicker('foreground') },
      { label: 'Fill', icon: PaintBucket, tool: 'paint-bucket' },
      { label: 'Clone', icon: Stamp, tool: 'clone-stamp' },
      { label: 'All tools', icon: Grid3x3 },
    ],
  },
];

const LOOKS: PhoneAction = { label: 'Looks', icon: Images, photo: true, run: open('looks') };

/** An added photo starts at this share of the picture: at full size it looks as if it replaced it. */
const ADDED_PHOTO_SHARE = 0.6;

/** Puts a photo from the device in the middle of the open one, with handles to move and resize it. */
async function addPhoto(file: File): Promise<void> {
  try {
    await runWithProgress({ label: 'Adding photo', detail: `Reading ${file.name}…`, percent: 30, completeDetail: 'Photo added' }, async () => {
      const loaded = await ImageLoader.loadFileToLayer(file);
      const { document: target, addLayer } = store();
      const layer = placeLayerOnCanvas(loaded, target.width * ADDED_PHOTO_SHARE, target.height * ADDED_PHOTO_SHARE);
      layer.x = Math.round((target.width - layer.width) / 2);
      layer.y = Math.round((target.height - layer.height) / 2);
      addLayer(layer);
    });
    store().setActiveTool('move');
    store().startTransform();
  } catch {
    notify('This photo could not be opened', 'error');
  }
}

/**
 * The phone's editing controls: five plainly named sections and Layers. The
 * chosen section's actions sit in the row above, so nothing else is on screen.
 */
export const PhoneToolbar: React.FC = () => {
  const { activeTool, setActiveTool, hasDocument, isWelcomeScreen, aiBusy, isSidebarOpen, setSidebarOpen, foregroundColor } =
    useEditorStore();
  const [section, setSection] = useState<SectionId>('adjust');
  const [allToolsOpen, setAllToolsOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const editing = hasDocument && !isWelcomeScreen;
  const waiting = usePhoneStart((s) => s.waiting);
  // A tile on the start screen named a job before the photo was open: start it now.
  const startJob = useEffectEvent((job: StartAction) => {
    usePhoneStart.setState({ waiting: null });
    const home = SECTIONS.find((s) => s.actions.some((a) => a.label === job));
    setSection(home?.id ?? 'effects');
    run(home?.actions.find((a) => a.label === job) ?? LOOKS);
  });
  useEffect(() => {
    if (editing && waiting) startJob(waiting);
  }, [editing, waiting]);

  if (!editing) return null;
  const current = SECTIONS.find((s) => s.id === section)!;

  function run(action: PhoneAction) {
    const state = store();
    if (state.transformState.active) state.commitTransform();
    if (action.photo) {
      const layer = pickPhotoLayer(state.layers, state.activeLayerId);
      if (!layer) {
        notify('There is no photo to change here. It may be locked or hidden: look in Layers.', 'warn');
        return;
      }
      if (layer.id !== state.activeLayerId) state.selectLayer(layer.id);
    }
    if (action.label === 'All tools') setAllToolsOpen(true);
    else if (action.label === 'Photo') fileRef.current?.click();
    else if (action.tool) setActiveTool(activeTool === action.tool ? 'move' : action.tool);
    else {
      if (activeTool !== 'move') setActiveTool('move');
      action.run?.();
    }
  }

  const chooseSection = (id: SectionId) => {
    setSidebarOpen(false);
    setSection(id);
    // A brush left on from the last section would paint on the next touch.
    if (id !== section && activeTool !== 'move') setActiveTool('move');
  };

  const navClass = (selected: boolean) =>
    `flex-1 min-w-0 h-16 flex flex-col items-center justify-center gap-1 text-ui-sm cursor-pointer touch-manipulation ${
      selected ? 'text-pea-bright font-semibold' : 'text-pea-muted'
    }`;
  /** The lit pill behind the icon of the open section. */
  const pillClass = (selected: boolean) =>
    `flex h-8 w-14 max-w-full items-center justify-center rounded-full transition-colors ${
      selected ? 'bg-pea-bright text-pea-darkest' : ''
    }`;

  return (
    <div className="shrink-0 bg-pea-darker border-t border-pea-border select-none z-40">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void addPhoto(file);
        }}
      />

      {section === 'effects' && (
        <LooksStrip
          disabled={aiBusy}
          onChoose={(id) => run({ ...LOOKS, run: () => store().openLooks(id) })}
          onChooseMine={(look) => run({ ...LOOKS, run: () => store().openAdjustments(look.adjustments) })}
        />
      )}

      {/* Keyed, so each section starts at its first action. Four and a half fit, so it shows there are more. */}
      <div
        key={section}
        role="group"
        aria-label={current.label}
        className="flex items-stretch overflow-x-auto no-scrollbar px-1.5 pt-2.5 pb-2 animate-panel-in"
      >
        {current.actions.map((action) => {
          const selected = !!action.tool && action.tool === activeTool;
          const busy = aiBusy && (section === 'ai' || !!action.photo);
          return (
            <button
              key={action.label}
              type="button"
              aria-pressed={action.tool ? selected : undefined}
              disabled={busy}
              onClick={() => run(action)}
              className={`w-[calc((100vw-0.75rem)/4.5)] max-w-24 shrink-0 px-1 flex flex-col items-center gap-1.5 text-ui-sm leading-tight text-center text-pea-bright cursor-pointer touch-manipulation disabled:opacity-40 ${
                selected ? 'font-semibold' : ''
              }`}
            >
              <span
                className={`flex size-13 shrink-0 items-center justify-center rounded-xl ${
                  selected ? 'bg-pea-bright text-pea-darkest' : 'bg-pea-hover [button:active>&]:bg-pea-active'
                }`}
              >
                <action.icon
                  size={22}
                  aria-hidden="true"
                  {...(action.label === 'Color' ? { fill: safeHexColor(foregroundColor, '#000000') } : {})}
                />
              </span>
              <span>{action.label}</span>
            </button>
          );
        })}
      </div>

      <nav aria-label="Editing sections" className="flex bg-pea-darkest px-1">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={!isSidebarOpen && section === id}
            onClick={() => chooseSection(id)}
            className={navClass(!isSidebarOpen && section === id)}
          >
            <span className={pillClass(!isSidebarOpen && section === id)}>
              <Icon size={20} aria-hidden="true" />
            </span>
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={isSidebarOpen}
          onClick={() => setSidebarOpen(!isSidebarOpen)}
          className={navClass(isSidebarOpen)}
        >
          <span className={pillClass(isSidebarOpen)}>
            <Layers size={20} aria-hidden="true" />
          </span>
          Layers
        </button>
      </nav>

      {allToolsOpen && <AllToolsSheet onClose={() => setAllToolsOpen(false)} />}
    </div>
  );
};
