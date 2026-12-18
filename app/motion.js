'use client';

import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function Motion({ children }) {
  const scope = useRef(null);
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.hero-reveal', { y: 16, duration: 0.7, stagger: 0.1, ease: 'power3.out' });
      if (document.documentElement.scrollHeight <= window.innerHeight + 10) return;

      gsap.to('.hero h1', { scale: 0.98, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.decision', { y: -35, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.utils.toArray('.reveal').forEach((element) => {
        gsap.from(element, { y: 22, duration: 0.65, ease: 'power2.out', scrollTrigger: { trigger: element, start: 'top 88%', once: true } });
      });
      gsap.from('.arch-box', { y: 18, stagger: 0.15, duration: 0.6, scrollTrigger: { trigger: '.architecture-diagram', start: 'top 80%', once: true } });
      gsap.from('.arch-link, .arch-vertical', { opacity: 0.25, stagger: 0.2, duration: 0.5, scrollTrigger: { trigger: '.architecture-diagram', start: 'top 75%', once: true } });
      gsap.utils.toArray('.count').forEach((element) => {
        const value = Number(element.dataset.value);
        const counter = { value: 0 };
        gsap.to(counter, { value, duration: 1, ease: 'power1.out', snap: { value: 1 }, onUpdate: () => { element.textContent = String(counter.value); }, scrollTrigger: { trigger: element, start: 'top 90%', once: true } });
      });
      const how = scope.current.querySelector('.how');
      if (window.matchMedia('(min-width: 900px) and (min-height: 700px)').matches && how.offsetHeight <= window.innerHeight) {
        const timeline = gsap.timeline({ scrollTrigger: { trigger: how, start: 'top top', end: '+=1000', pin: true, scrub: 0.5, invalidateOnRefresh: true } });
        timeline.from('.progress-fill', { scaleX: 0, ease: 'none', duration: 1 }, 0)
          .from('.tool', { y: 18, stagger: 0.14, duration: 0.3 }, 0);
      }
    });
    return () => media.revert();
  }, { scope });
  return <div ref={scope}>{children}</div>;
}
