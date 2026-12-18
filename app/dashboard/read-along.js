'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

/** A visual, user-controlled reading guide; it does not imply an audio recording. */
export default function ReadAlong({ text }) {
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [marker, setMarker] = useState(null);
  const textRef = useRef(null);
  const wordRefs = useRef([]);

  useEffect(() => { setIndex(-1); setPlaying(false); }, [text]);
  useEffect(() => {
    if (!playing) return;
    if (index >= words.length - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setIndex(index + 1), 350);
    return () => window.clearTimeout(timer);
  }, [playing, index, words.length]);

  useEffect(() => {
    const update = () => {
      const container = textRef.current;
      const word = wordRefs.current[index];
      if (!container || !word) { setMarker(null); return; }
      const parent = container.getBoundingClientRect();
      const rect = word.getBoundingClientRect();
      setMarker({ x: rect.left - parent.left, y: rect.top - parent.top, width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    if (textRef.current) observer.observe(textRef.current);
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, [index, text]);

  function toggle() {
    if (!playing && index >= words.length - 1) setIndex(-1);
    setPlaying(value => !value);
  }

  return <div className="read-guide"><div className="read-guide-top"><div><span className="dash-label">GUIDED READING</span><p>Follow the reasoning, one word at a time.</p></div><div className="guide-controls"><button type="button" className="guide-step" aria-label="Previous word" onClick={() => setIndex(value => Math.max(0, value - 1))}>‹</button><button type="button" className="guide-step" aria-label="Next word" onClick={() => setIndex(value => Math.min(words.length - 1, value + 1))}>›</button><button type="button" className="guide-control" onClick={toggle} aria-pressed={playing}>{playing ? 'Pause' : index >= words.length - 1 ? 'Read again' : 'Follow text'} <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span></button></div></div><p className="guide-text" ref={textRef} aria-label={text}><span className="guide-pill" aria-hidden="true" style={marker ? { opacity: 1, transform: `translate(${marker.x}px, ${marker.y}px)`, width: marker.width, height: marker.height } : { opacity: 0 }} />{words.map((word, i) => <button ref={element => { wordRefs.current[i] = element; }} key={`${i}-${word}`} type="button" tabIndex={-1} aria-hidden="true" className={i === index ? 'guide-word is-current' : i < index ? 'guide-word is-read' : 'guide-word'} onClick={() => setIndex(i)}>{word}</button>)}</p><p className="guide-hint">Visual guide only · Select a word to jump ahead</p></div>;
}
