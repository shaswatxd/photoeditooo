import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { APP_VERSION, APP_LICENSE, DEVELOPER_CREDIT } from '../../config/appInfo';
import { ShieldCheck, Layers, Cpu, Sliders } from 'lucide-react';
import { Button, Modal } from '../ui';

export const AboutModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);

  const isOpen = modalOpen === 'about';
  const handleClose = () => openModal(null);

  return (
    <Modal
      open={isOpen}
      onClose={handleClose}
      titleId="about-dialog-title"
      title={
        <div className="flex items-center space-x-2">
          <PhotoeditoooLogo />
          <span className="text-ui-xs uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded-xs bg-pea-accent/20 text-blue-400 border border-pea-accent/30">
            v{APP_VERSION}
          </span>
        </div>
      }
      footer={
        <div className="w-full flex items-center justify-between text-ui-xs text-pea-text">
          <span>
            {APP_LICENSE} License · {DEVELOPER_CREDIT}
          </span>
          <Button variant="primary" size="sm" onClick={handleClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-ui-sm">
        <div>
          <h2 className="text-ui-md font-semibold text-pea-bright mb-1">
            Browser-based layered photo editor
          </h2>
          <p className="text-pea-text leading-relaxed">
            Edit raster images, masks, text, vector shapes, and PSD files directly in your browser.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 py-1">
          <div className="flex items-start space-x-2 p-2.5 rounded-xs bg-pea-darkest border border-pea-border/60">
            <ShieldCheck size={16} className="text-pea-success shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-medium text-pea-bright">Local file editing</p>
              <p className="text-ui-xs text-pea-text">
                Files stay on your device. URL imports use this site&apos;s relay only.
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-2 p-2.5 rounded-xs bg-pea-darkest border border-pea-border/60">
            <Layers size={16} className="text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-medium text-pea-bright">PSD support</p>
              <p className="text-ui-xs text-pea-text">Layers, groups, masks, and blend modes.</p>
            </div>
          </div>

          <div className="flex items-start space-x-2 p-2.5 rounded-xs bg-pea-darkest border border-pea-border/60">
            <Cpu size={16} className="text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-medium text-pea-bright">On-device processing</p>
              <p className="text-ui-xs text-pea-text">Web Worker filters and local segmentation.</p>
            </div>
          </div>

          <div className="flex items-start space-x-2 p-2.5 rounded-xs bg-pea-darkest border border-pea-border/60">
            <Sliders size={16} className="text-purple-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-medium text-pea-bright">Non-destructive edits</p>
              <p className="text-ui-xs text-pea-text">Adjustment layers, smart filters, and masks.</p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
