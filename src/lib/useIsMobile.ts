import { useSyncExternalStore } from 'react';

// Khớp với breakpoint mobile trong styles.css.
const query = window.matchMedia('(max-width: 760px)');

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useIsMobile = () => useSyncExternalStore(subscribe, () => query.matches);
