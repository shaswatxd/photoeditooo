import React, { useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { APP_VERSION, DEVELOPER_CREDIT, DEVELOPER_NAME, APP_LICENSE } from '../../config/appInfo';
import { X, ShieldCheck, Layers, Cpu, Sparkles, Heart } from 'lucide-react';

export const AboutModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const isOpen = modalOpen === 'about';

  useEffect(() => {
    if (!isOpen) return;

    // Focus close button on open
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        openModal(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, openModal]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-[150] p-4 select-none"
      onClick={() => openModal(null)}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-dialog-title"
        className="bg-pea-panel border border-pea-border rounded-sm shadow-2xl max-w-md w-full overflow-hidden text-pea-bright"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-pea-border bg-pea-darker">
          <div className="flex items-center space-x-2">
            <PhotoeditoooLogo />
            <span className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded-xs bg-blue-500/20 text-blue-400 border border-blue-500/30">
              v{APP_VERSION} Pro
            </span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-white p-1 rounded-xs transition-colors cursor-pointer"
            aria-label="Close About dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          <div>
            <h2 id="about-dialog-title" className="text-sm font-semibold text-white mb-1">
              Professional In-Browser Layered Graphics Editor
            </h2>
            <p className="text-pea-text leading-relaxed">
              Full raster photo workstation featuring multi-layer compositing, blend modes,
              non-destructive layer styles, real-time filters, and complete PSD interoperability.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 py-2">
            <div className="flex items-start space-x-2 p-2 rounded-xs bg-pea-darkest border border-pea-border/60">
              <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">100% Client-Side</p>
                <p className="text-[10px] text-pea-text">Zero cloud uploads. Total privacy.</p>
              </div>
            </div>

            <div className="flex items-start space-x-2 p-2 rounded-xs bg-pea-darkest border border-pea-border/60">
              <Layers size={16} className="text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">PSD Interop</p>
                <p className="text-[10px] text-pea-text">Layers, opacity, and blend modes.</p>
              </div>
            </div>

            <div className="flex items-start space-x-2 p-2 rounded-xs bg-pea-darkest border border-pea-border/60">
              <Cpu size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Canvas 2D Engine</p>
                <p className="text-[10px] text-pea-text">Sub-pixel precision rendering.</p>
              </div>
            </div>

            <div className="flex items-start space-x-2 p-2 rounded-xs bg-pea-darkest border border-pea-border/60">
              <Sparkles size={16} className="text-purple-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-white">Pro Filters</p>
                <p className="text-[10px] text-pea-text">Levels, curves, blur, & sharpen.</p>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 px-2.5 py-2 rounded-xs bg-pea-accent/10 border border-pea-accent/40">
            <Heart size={14} className="text-pink-400 shrink-0" />
            <p className="text-[11px] text-pea-bright font-medium">{DEVELOPER_CREDIT}</p>
          </div>

          <div className="pt-2 border-t border-pea-border/60 flex items-center justify-between text-[11px] text-pea-text">
            <span>
              {APP_LICENSE} License © 2026 {DEVELOPER_NAME}
            </span>
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-3 py-1 rounded-xs bg-pea-accent hover:bg-pea-accent/90 text-white font-medium cursor-pointer transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
