'use client';
import {useEffect, useRef, type ReactNode} from 'react';
import {useReducedMotion} from 'motion/react';

const STEP = 12, MAX_R = 5.6, BG = '#524ae9', DOT = '#fc5000';

/**
 * Shaped chromatic halftone poster: violet stage, orange variable-radius dots, and two canvas
 * cut-outs sized from the real headline and support blocks so the layout adapts at any width.
 * The dots drift at ~0.15 Hz and swell near a mouse pointer; reduced motion draws one still frame.
 */
export default function HalftonePoster({headline, support}: {headline: ReactNode; support: ReactNode}) {
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null), sup = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = root.current, cv = canvas.current, hd = head.current, sp = sup.current;
    const ctx = cv?.getContext('2d');
    if (!el || !cv || !hd || !sp || !ctx) return;
    let w = 0, h = 0, raf = 0, last = 0, visible = true;
    const pointer = {x: -9999, y: -9999};

    const pocket = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 40); else ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.fill();
    };
    const draw = (now: number) => {
      const phase = reduce ? 0 : (now / 1000) * 0.15 * Math.PI * 2;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(0, 0, w, h, 40); else ctx.rect(0, 0, w, h);
      ctx.clip();
      ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = DOT;
      for (let y = STEP / 2; y < h; y += STEP) for (let x = STEP / 2; x < w; x += STEP) {
        const field = (Math.sin(x * 0.011 + phase + Math.sin(y * 0.007) * 2) + Math.sin(y * 0.013 - phase * 0.8 + Math.cos(x * 0.005) * 2) + Math.sin((x + y) * 0.006 + phase * 0.5)) / 3;
        let r = Math.pow((field + 1) / 2, 1.4) * MAX_R;
        const dx = x - pointer.x, dy = y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 19600) r *= 1 + 0.7 * (1 - Math.sqrt(d2) / 140);
        if (r < 0.4) continue;
        ctx.beginPath(); ctx.arc(x, y, Math.min(r, STEP / 2 - 0.4), 0, 6.2832); ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      pocket(-40, -40, hd.offsetLeft + hd.offsetWidth, hd.offsetTop + hd.offsetHeight);
      pocket(sp.offsetLeft, sp.offsetTop, w + 40, h + 40);
      ctx.restore();
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = el.clientWidth; h = el.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden || now - last < 33) return;
      last = now; draw(now);
    };
    const observer = new ResizeObserver(resize); observer.observe(el); observer.observe(hd); observer.observe(sp);
    const io = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; }); io.observe(el);
    const move = (event: PointerEvent) => { if (event.pointerType !== 'mouse') return; const box = el.getBoundingClientRect(); pointer.x = event.clientX - box.left; pointer.y = event.clientY - box.top; };
    const leave = () => { pointer.x = pointer.y = -9999; };
    if (!reduce) { raf = requestAnimationFrame(loop); el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave); }
    return () => { cancelAnimationFrame(raf); observer.disconnect(); io.disconnect(); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [reduce]);

  return <section ref={root} className="bv2-poster" aria-labelledby="poster-title">
    <div className="bv2-poster-fallback" aria-hidden="true" />
    <canvas ref={canvas} aria-hidden="true" />
    <div ref={head} className="bv2-poster-head">{headline}</div>
    <div ref={sup} className="bv2-poster-support">{support}</div>
  </section>;
}
