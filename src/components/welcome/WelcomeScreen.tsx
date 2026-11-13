import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import {
  PlusCircle,
  FolderOpen,
  LayoutTemplate,
  Shapes,
  Globe,
  UploadCloud,
  Monitor,
  Share2,
  Printer,
  Image as ImageIcon,
  Scissors,
  Scan,
  Wand2,
  Layers,
  PenTool,
  Cpu,
  FileCode,
} from 'lucide-react';

interface WelcomeScreenProps {
  onOpenFile?: () => void;
  onOpenUrl?: (url: string) => void;
}

const SUPPORTED_FORMATS = [
  { name: 'PSD', desc: 'Photoshop' },
  { name: 'PNG', desc: 'Portable Network' },
  { name: 'JPG', desc: 'JPEG' },
  { name: 'WEBP', desc: 'WebP' },
  { name: 'SVG', desc: 'Vector Graphic' },
  { name: 'PDF', desc: 'Document' },
  { name: 'AI', desc: 'Illustrator' },
  { name: 'XD', desc: 'Adobe XD' },
  { name: 'SKETCH', desc: 'Sketch App' },
  { name: 'XCF', desc: 'GIMP' },
  { name: 'RAW', desc: 'Camera Raw' },
];

const PRESETS = [
  {
    category: 'Social Media',
    icon: Share2,
    items: [
      { name: 'Instagram Post', width: 1080, height: 1080, ratio: '1:1' },
      { name: 'Instagram Story / Reel', width: 1080, height: 1920, ratio: '9:16' },
      { name: 'YouTube Thumbnail', width: 1280, height: 720, ratio: '16:9' },
      { name: 'Twitter / X Banner', width: 1500, height: 500, ratio: '3:1' },
    ],
  },
  {
    category: 'Screen & Display',
    icon: Monitor,
    items: [
      { name: 'Full HD 1080p', width: 1920, height: 1080, ratio: '16:9' },
      { name: '2K Quad HD', width: 2560, height: 1440, ratio: '16:9' },
      { name: '4K Ultra HD', width: 3840, height: 2160, ratio: '16:9' },
      { name: 'Mobile Screen', width: 1170, height: 2532, ratio: '19.5:9' },
    ],
  },
  {
    category: 'Print (300 DPI)',
    icon: Printer,
    items: [
      { name: 'A4 Paper', width: 2480, height: 3508, ratio: '1:√2' },
      { name: 'US Letter', width: 2550, height: 3300, ratio: '8.5:11' },
    ],
  },
];

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenFile }) => {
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

  useEffect(() => {
    const handleResize = () => setIsMobile(isMobileOrTouchDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleOpenUrlPrompt = () => {
    openModal('open-url');
  };

  const handleSafeSampleLoad = () => {
    if (hasDocument && isDirty) {
      requestDiscardConfirmation(
        () => loadSampleProject(),
        `Document "${doc.name}" has unsaved changes. Loading sample artwork will replace your workspace.`,
        'Load Sample Artwork'
      );
    } else {
      loadSampleProject();
    }
  };

  const handleSafePresetSelect = (preset: { name: string; width: number; height: number }) => {
    const doInit = () => {
      initDocument({
        name: preset.name.toLowerCase().replace(/[\s/]+/g, '-'),
        width: preset.width,
        height: preset.height,
        fillWhite: true,
      });
    };

    if (hasDocument && isDirty) {
      requestDiscardConfirmation(
        doInit,
        `Document "${doc.name}" has unsaved changes. Starting a new preset will replace your workspace.`,
        'New Preset'
      );
    } else {
      doInit();
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#14161b] text-pea-text overflow-y-auto select-none p-4 sm:p-8 custom-scrollbar">
      <div className="max-w-5xl mx-auto w-full flex flex-col space-y-8 my-auto">
        
        {/* 1. Brand Logo Badge */}
        <div className="text-center pt-2">
          <div className="inline-flex items-center space-x-3.5 px-6 py-2.5 sm:px-8 sm:py-3.5 bg-pea-darker border border-pea-border rounded-full shadow-2xl shadow-black/40 hover:border-sky-500/50 transition-all group">
            <PhotoeditoooIcon size={38} className="group-hover:scale-105 transition-transform" />
            <span className="font-black text-2xl sm:text-3xl tracking-tight select-none flex items-center">
              <span className="text-pea-bright font-extrabold">Photo</span>
              <span className="text-sky-400 font-black">Editooo</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-pea-muted font-medium tracking-wide mt-2.5">
            Professional In-Browser Photo &amp; Graphic Workstation
          </p>
          <div className="mt-2.5">
            <a
              href="https://github.com/shaswatxd"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-pea-darker border border-pea-border/80 hover:border-pea-accent/50 text-[11px] text-pea-text/75 hover:text-pea-bright transition-all cursor-pointer shadow-xs group"
            >
              <span>Developed by</span>
              <span className="text-sky-400 font-semibold group-hover:underline">ShaswatCrafts</span>
              <span className="text-pea-border">·</span>
              <span className="text-pea-text/50 flex items-center gap-1">
                <svg className="w-3 h-3 inline text-pea-text/70" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                GitHub
              </span>
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
            {[
              { label: 'AI Remove BG', icon: Scissors },
              { label: 'Select Subject', icon: Scan },
              { label: 'Content-Aware Fill', icon: Wand2 },
              { label: '16 Blend Modes', icon: Layers },
              { label: 'Vector Shapes', icon: PenTool },
              { label: 'Worker Filters', icon: Cpu },
              { label: 'Full PSD Support', icon: FileCode },
            ].map(({ label, icon: BadgeIcon }) => (
              <span
                key={label}
                className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-xs border border-pea-border bg-pea-panel/90 text-[10px] text-pea-text/90 font-medium tracking-wide"
              >
                <BadgeIcon size={11} className="text-sky-400/90 shrink-0" />
                <span>{label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* 2. Main Action Buttons (Pro Studio Workstation Style) */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            onClick={() => openModal('new-doc')}
            className="flex items-center space-x-2 px-5 py-2.5 bg-pea-accent hover:bg-blue-500 text-white font-semibold rounded-xs text-xs sm:text-sm shadow-sm transition-colors cursor-pointer"
          >
            <PlusCircle size={15} />
            <span>New Project</span>
            {!isMobile && (
              <span className="text-[10px] opacity-80 font-mono ml-1 hidden sm:inline bg-black/20 px-1.5 py-0.5 rounded-2xs">Ctrl+N</span>
            )}
          </button>

          <button
            onClick={onOpenFile}
            className="flex items-center space-x-2 px-5 py-2.5 bg-pea-darker hover:bg-pea-hover border border-pea-border hover:border-pea-text/30 text-pea-bright font-medium rounded-xs text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <FolderOpen size={15} className="text-pea-text" />
            <span>{isMobile ? 'Open From Device' : 'Open From Computer'}</span>
            {!isMobile && (
              <span className="text-[10px] opacity-60 font-mono ml-1 hidden sm:inline bg-pea-darkest px-1.5 py-0.5 rounded-2xs">Ctrl+O</span>
            )}
          </button>

          <button
            onClick={handleSafeSampleLoad}
            className="flex items-center space-x-2 px-4 py-2.5 bg-pea-darker hover:bg-pea-hover border border-pea-border hover:border-pea-text/30 text-pea-bright font-medium rounded-xs text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <LayoutTemplate size={15} className="text-sky-400" />
            <span>Sample Artwork Template</span>
          </button>

          <button
            onClick={handleOpenUrlPrompt}
            className="flex items-center space-x-1.5 px-4 py-2.5 bg-pea-darker hover:bg-pea-hover border border-pea-border hover:border-pea-text/30 text-pea-bright font-medium rounded-xs text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Globe size={14} className="text-pea-text" />
            <span>Open from URL</span>
          </button>

          <button
            onClick={() => openModal('stock-photos')}
            className="flex items-center space-x-1.5 px-4 py-2.5 bg-pea-darker hover:bg-pea-hover border border-pea-border hover:border-pea-text/30 text-pea-bright font-medium rounded-xs text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <ImageIcon size={14} className="text-sky-400" />
            <span>Stock Photos</span>
          </button>

          <button
            onClick={() => openModal('elements')}
            className="flex items-center space-x-1.5 px-4 py-2.5 bg-pea-darker hover:bg-pea-hover border border-pea-border hover:border-pea-text/30 text-pea-bright font-medium rounded-xs text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Shapes size={14} className="text-sky-400" />
            <span>Stickers &amp; Badges</span>
          </button>
        </div>

        {/* 3. Drop zone on desktop / supported-format reference on touch devices.
            On mobile the "Open From Device" button above is the single open action. */}
        {isMobile ? (
          <div className="border border-pea-border/60 rounded-xs p-3 text-center bg-pea-darkest/40">
            <div className="text-[11px] font-medium text-pea-bright">Supported files</div>
            <div className="text-[10px] text-pea-text/60 mt-0.5">
              Images, PSD and PhotoEditooo projects open as layers
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 max-w-xl mx-auto">
              {SUPPORTED_FORMATS.map((fmt) => (
                <span
                  key={fmt.name}
                  title={fmt.desc}
                  className="px-2 py-0.5 bg-pea-panel border border-pea-border/60 text-[10px] font-mono text-pea-text/80 rounded-2xs"
                >
                  {fmt.name}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div
            onClick={onOpenFile}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={() => {
              setIsDragging(false);
            }}
            className={`border-2 border-dashed rounded-xs p-6 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-blue-500 bg-blue-500/10 scale-[1.01]'
                : 'border-pea-border/80 bg-pea-darkest/50 hover:border-pea-accent/50'
            }`}
          >
            <div className="flex flex-col items-center space-y-2 pointer-events-none">
              <UploadCloud
                size={32}
                className={isDragging ? 'text-blue-400 animate-bounce' : 'text-pea-text/50'}
              />
              <div className="text-xs sm:text-sm font-medium text-pea-bright">
                Drag &amp; drop files here, or click to browse
              </div>
              <div className="text-[11px] text-pea-text/60">
                Images, PSD and PhotoEditooo projects · paste image or image URL with Ctrl+V
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-3 max-w-xl">
                {SUPPORTED_FORMATS.map((fmt) => (
                  <span
                    key={fmt.name}
                    title={fmt.desc}
                    className="px-2 py-0.5 bg-pea-panel border border-pea-border/60 text-[10px] font-mono text-pea-text/80 rounded-2xs"
                  >
                    {fmt.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4. One-Click Quick Presets Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-pea-border/50 text-xs font-semibold text-pea-bright uppercase tracking-wider">
            <span>Quick Start Presets</span>
            <span className="text-[10px] text-pea-text/60 font-normal">Click any preset to begin instantly</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PRESETS.map((group) => (
              <div key={group.category} className="bg-pea-panel/60 border border-pea-border/70 rounded-xs p-3 space-y-2">
                <div className="flex items-center space-x-1.5 text-pea-bright font-medium text-xs pb-1 border-b border-pea-border/40">
                  <group.icon size={13} className="text-blue-400" />
                  <span>{group.category}</span>
                </div>
                <div className="space-y-1">
                  {group.items.map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() => handleSafePresetSelect(preset)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-xs hover:bg-blue-600/20 hover:text-blue-300 text-left text-xs transition-colors cursor-pointer group"
                    >
                      <span className="font-medium text-pea-bright group-hover:text-white truncate">
                        {preset.name}
                      </span>
                      <span className="font-mono text-[10px] text-pea-text/60 group-hover:text-blue-300 shrink-0 ml-2">
                        {preset.width} × {preset.height}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};
