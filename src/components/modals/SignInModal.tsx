import React, { useEffect } from 'react';
import { Cloud, FileDown, MonitorSmartphone, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { dropWaitingLook } from '../../store/myLooks';
import { useSignInPrompt, type SignInReason } from '../../store/useSignInPrompt';
import { SignInForm } from '../common/SignInForm';
import { Modal } from '../ui';

const HEADLINES: Record<SignInReason, string> = {
  general: 'Your work, on every device',
  look: 'Sign in to keep this look',
  cloud: 'Sign in to save to the cloud',
  ai: 'Sign in to use AI tools',
  save: 'Sign in to save this file',
};

const BENEFITS = [
  { icon: Sparkles, text: 'Remove backgrounds and objects, blur, retouch and enlarge with AI' },
  { icon: FileDown, text: 'Save PSD, PDF, TIFF and SVG files, and larger sizes' },
  { icon: Cloud, text: 'Keep projects and your own looks in the cloud' },
  { icon: MonitorSmartphone, text: 'The same settings and actions on phone and computer' },
];

/** Opens only when someone asks for a feature that needs an account, or presses Sign in. */
export const SignInModal: React.FC = () => {
  const reason = useSignInPrompt((s) => s.reason);
  const user = useAuthStore((s) => s.user);
  const close = () => {
    // A link already sent by email may still be opened, so its look is kept.
    useSignInPrompt.setState({ reason: null });
  };

  // Signed in, for example from the emailed link in another tab.
  useEffect(() => {
    if (user) useSignInPrompt.setState({ reason: null });
  }, [user]);

  return (
    <Modal open={reason !== null} onClose={close} title="Sign in" titleId="sign-in-title" maxWidthClass="max-w-sm" stacked>
      <h2 className="m-0 text-[22px] leading-7 font-semibold text-balance text-pea-bright">{HEADLINES[reason ?? 'general']}</h2>
      <ul className="m-0 mt-4 mb-6 flex list-none flex-col gap-3 p-0">
        {BENEFITS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 text-ui-base text-pea-text">
            <Icon size={18} aria-hidden="true" className="mt-px shrink-0 text-pea-bright" />
            {text}
          </li>
        ))}
      </ul>
      <SignInForm />
      <p className="m-0 mt-5 text-ui-sm text-pea-muted">
        Free. AI runs on your device: a photo is uploaded only when you choose Save to cloud.{' '}
        <a href="/privacy" target="_blank" rel="noreferrer" className="text-pea-text underline underline-offset-2">
          Privacy
        </a>
      </p>
      <button
        type="button"
        onClick={() => {
          dropWaitingLook();
          close();
        }}
        className="mt-2 min-h-11 w-full cursor-pointer text-ui-base font-semibold text-pea-text hover:text-pea-bright"
      >
        Not now
      </button>
    </Modal>
  );
};
