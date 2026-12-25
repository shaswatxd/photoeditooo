import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 767px)';

const onChange = (notify: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

/** True below Tailwind's `md` breakpoint, where the editor uses its phone layout. */
export const useIsPhone = () => useSyncExternalStore(onChange, () => window.matchMedia(PHONE).matches);
