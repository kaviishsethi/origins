// Origins useViewport.
//
// One responsive + reduced-motion hook shared by every screen. "Desktop" means a landscape frame at
// least 768px wide (the 1600×900 scene, scrolled); everything else — phones and portrait tablets
// such as 1024×1366 — gets the 900×1600 portrait framing, so a tall screen never crops 58% of a
// landscape scene.

import { useEffect, useState } from 'react';

export interface ViewportInfo {
  desktop: boolean;
  reducedMotion: boolean;
}

function isLandscapeDesktop(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= window.innerHeight && window.innerWidth >= 768;
}

export function useViewport(): ViewportInfo {
  const [desktop, setDesktop] = useState<boolean>(isLandscapeDesktop);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const onResize = () => setDesktop(isLandscapeDesktop());
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => setReducedMotion(mq.matches);
    onMq();
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  }, []);

  return { desktop, reducedMotion };
}
