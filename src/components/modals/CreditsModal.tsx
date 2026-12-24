import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { APP_LICENSE, APP_NAME, DEVELOPER_NAME, DEVELOPER_URL } from '../../config/appInfo';
import { Button, Modal } from '../ui';

const SOFTWARE: [name: string, licence: string][] = [
  ['React, zustand', 'MIT'],
  ['ag-psd, UTIF, heic2any, polygon-clipping', 'MIT'],
  ['ONNX Runtime Web', 'MIT'],
  ['Lucide icons', 'ISC'],
  ['PDF.js, MediaPipe', 'Apache 2.0'],
  ['DOMPurify', 'Apache 2.0 or MPL 2.0'],
  ['LibRaw, through libraw-wasm', 'LGPL 2.1 or CDDL 1.0'],
  ['DINish and IBM Plex Sans fonts', 'Open Font License 1.1'],
];

const MODELS: [name: string, licence: string, file?: string][] = [
  ['MI-GAN', 'MIT', '/models/MIGAN-LICENSE.txt'],
  ['Real-ESRGAN', 'BSD 3-Clause', '/models/REALESRGAN-LICENSE.txt'],
  ['Depth Anything V2 Small', 'Apache 2.0', '/models/DEPTH-ANYTHING-V2-LICENSE.txt'],
  ['MediaPipe models', 'Apache 2.0'],
];

const link = 'text-pea-bright underline underline-offset-4';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="m-0 mb-1.5 text-ui-base font-semibold text-pea-muted">{title}</h3>
    {children}
  </section>
);

export const CreditsModal: React.FC = () => {
  const open = useEditorStore((s) => s.modalOpen === 'credits');
  const openModal = useEditorStore((s) => s.openModal);
  const close = () => openModal(null);

  return (
    <Modal
      open={open}
      onClose={close}
      titleId="credits-title"
      title="Credits and licences"
      footer={
        <Button variant="primary" onClick={close}>
          Close
        </Button>
      }
    >
      <div className="flex flex-col gap-5 text-ui-base text-pea-text">
        <p className="m-0">
          {APP_NAME} is crafted by{' '}
          <a href={DEVELOPER_URL} target="_blank" rel="noopener noreferrer" className={link}>
            {DEVELOPER_NAME}
          </a>{' '}
          and shared under the {APP_LICENSE} licence.
        </p>
        <Section title="Software">
          <ul className="m-0 list-none p-0">
            {SOFTWARE.map(([name, licence]) => (
              <li key={name} className="flex justify-between gap-4 py-1">
                <span>{name}</span>
                <span className="text-right text-pea-muted">{licence}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="AI models">
          <ul className="m-0 list-none p-0">
            {MODELS.map(([name, licence, file]) => (
              <li key={name} className="flex justify-between gap-4 py-1">
                <span>{name}</span>
                {file ? (
                  <a href={file} target="_blank" rel="noopener" className={`text-right ${link}`}>
                    {licence}
                  </a>
                ) : (
                  <span className="text-right text-pea-muted">{licence}</span>
                )}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Photos">
          <p className="m-0">
            The built-in photos are free to use (CC0 or public domain). Each photographer is named under their photo in
            Browse stock photos.
          </p>
        </Section>
      </div>
    </Modal>
  );
};
