import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { APP_NAME, APP_VERSION, APP_LICENSE, DEVELOPER_CREDIT } from '../../config/appInfo';
import { Button, Modal } from '../ui';

const POINTS: [name: string, text: string][] = [
  ['Local file editing', "Files stay on your device. URL imports use this site's relay only."],
  ['PSD support', 'Layers, groups, masks and blend modes.'],
  ['On-device processing', 'Filters and object selection run on this device.'],
  ['Non-destructive edits', 'Adjustment layers, smart filters and masks.'],
];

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
      title={`${APP_NAME} ${APP_VERSION}`}
      footer={
        <div className="w-full flex items-center justify-between text-ui-xs text-pea-text">
          <span>
            {DEVELOPER_CREDIT}. {APP_LICENSE} licence.
          </span>
          <Button variant="primary" size="sm" onClick={handleClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-ui-base">
        <div>
          <h2 className="text-ui-md font-semibold text-pea-bright mb-1">
            Browser-based layered photo editor
          </h2>
          <p className="text-pea-text leading-relaxed">
            Edit raster images, masks, text, vector shapes, and PSD files directly in your browser.
          </p>
        </div>

        <dl className="m-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {POINTS.map(([name, text]) => (
            <div key={name}>
              <dt className="font-semibold text-pea-bright">{name}</dt>
              <dd className="m-0 text-pea-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
};
