'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Show only while the initial request is slow; it may be a sleeping service.
export default function useWakeNotice() {
  const [waiting, setWaiting] = useState(false);
  const timer = useRef(null);

  const start = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting(false);
    timer.current = setTimeout(() => setWaiting(true), 3000);
  }, []);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting(false);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { waiting, start, stop };
}
