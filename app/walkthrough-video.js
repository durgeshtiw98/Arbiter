'use client';

import { useEffect, useRef, useState } from 'react';

export default function WalkthroughVideo() {
  const video = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [showControls, setShowControls] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.play().catch(() => {});
  }, []);

  function togglePlayback() {
    const element = video.current;
    if (!element) return;
    if (element.paused) element.play().catch(() => setShowControls(true));
    else element.pause();
  }

  function toggleSound() {
    const element = video.current;
    if (!element) return;
    element.muted = !element.muted;
    setMuted(element.muted);
  }

  return <figure className="video-frame">
    <div className="walkthrough-player">
      <video ref={video} controls={showControls} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onVolumeChange={event => setMuted(event.currentTarget.muted)} playsInline muted loop preload="metadata" poster="/arbiter-video-poster.svg" aria-label="Arbiter walkthrough video">
        <source src="/videos/arbiter-walkthrough.mp4" type="video/mp4" />
        Your browser does not support embedded video. <a href="/videos/arbiter-walkthrough.mp4">Download the walkthrough</a>.
      </video>
      {!showControls && <div className="walkthrough-controls" aria-label="Walkthrough controls">
        <button className="walkthrough-control walkthrough-sound" type="button" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Mute sound'} title={muted ? 'Turn sound on' : 'Mute sound'}>
          {muted ? <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4ZM17 9l4 6m0-6-4 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Zm12-1a5 5 0 0 1 0 8m2-11a9 9 0 0 1 0 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </button>
        <button className="walkthrough-control walkthrough-toggle" type="button" onClick={togglePlayback} aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'} title={playing ? 'Pause' : 'Play'}>
          {playing ? <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4.8a1 1 0 0 1 1.5-.87l10.1 7.2a1.07 1.07 0 0 1 0 1.74l-10.1 7.2A1 1 0 0 1 8 19.2V4.8Z"/></svg>}
        </button>
        <button className="walkthrough-more" type="button" onClick={() => setShowControls(true)}>Video controls</button>
      </div>}
    </div>
    <figcaption><span>Product walkthrough</span><span>Approximately 1 minute 20 seconds</span><span>Synthetic data</span></figcaption>
  </figure>;
}
