'use client';
import {useRef} from 'react';
import {motion, useReducedMotion, useScroll, useTransform} from 'motion/react';

const C = Math.cos(Math.PI / 6);
const project = (x: number, y: number, z: number): [number, number] => [(x - y) * C, (x + y) * 0.5 - z];
const pts = (points: Array<[number, number]>) => points.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');

type Block = {x: number; y: number; z: number; w: number; d: number; h: number; controls?: number};
const SCENES: Record<'conduit' | 'relay', {blocks: Block[]; rails: Array<[number, number, number, number, number, number]>}> = {
  conduit: {
    blocks: [{x: -120, y: 40, z: 0, w: 90, d: 90, h: 120, controls: 2}, {x: 20, y: -60, z: 0, w: 110, d: 80, h: 190, controls: 3}, {x: 150, y: 60, z: 0, w: 80, d: 100, h: 80, controls: 1}],
    rails: [[-30, 85, 40, 20, -20, 60], [130, -20, 70, 150, 80, 50]],
  },
  relay: {
    blocks: [{x: -150, y: -20, z: 0, w: 120, d: 120, h: 60, controls: 3}, {x: -110, y: -10, z: 60, w: 70, d: 70, h: 90, controls: 2}, {x: 60, y: 30, z: 0, w: 100, d: 90, h: 150, controls: 2}, {x: 190, y: -70, z: 0, w: 70, d: 70, h: 50, controls: 1}],
    rails: [[-30, 40, 30, 60, 70, 30], [160, 60, 30, 200, -30, 30]],
  },
};

function Cuboid({x, y, z, w, d, h, controls = 0}: Block) {
  const p = (dx: number, dy: number, dz: number) => project(x + dx, y + dy, z + dz);
  const top = pts([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)]);
  const right = pts([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)]);
  const left = pts([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)]);
  const dots = Array.from({length: controls}, (_, index) => p((w / (controls + 1)) * (index + 1), d / 2, h));
  return <g stroke="#f7f6f2" strokeWidth="1" strokeLinejoin="round">
    <polygon points={left} fill="#070607" /><polygon points={right} fill="#151317" /><polygon points={top} fill="#070607" />
    {dots.map(([cx, cy], index) => <ellipse key={index} cx={cx} cy={cy} rx="7" ry="4" fill="#f7f6f2" stroke="none" />)}
    <line {...(() => { const [x1, y1] = p(8, d, h * 0.35), [x2, y2] = p(w - 8, d, h * 0.35); return {x1, y1, x2, y2}; })()} strokeDasharray="2 5" />
  </g>;
}

/** Black-and-cream isometric machinery on a flat saturated panel. Scroll nudges the mechanism ±16px. */
export default function IsometricArt({scene, tone, label}: {scene: 'conduit' | 'relay'; tone: 'orange' | 'violet'; label: string}) {
  const ref = useRef<HTMLDivElement>(null), reduce = useReducedMotion();
  const {scrollYProgress} = useScroll({target: ref, offset: ['start end', 'end start']});
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [16, -16]);
  const {blocks, rails} = SCENES[scene];
  return <div ref={ref} className={'bv2-art ' + (tone === 'orange' ? 'bv2-orange' : 'bv2-violet')} role="img" aria-label={label}>
    <svg viewBox="-340 -230 680 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <motion.g style={{y}}>
        {rails.map(([x1, y1, z1, x2, y2, z2], index) => {
          const [ax, ay] = project(x1, y1, z1), [bx, by] = project(x2, y2, z2);
          return <g key={index} stroke="#f7f6f2" strokeWidth="1.5" strokeDasharray="2 6">{[-4, 4].map(offset => <line key={offset} x1={ax} y1={ay + offset} x2={bx} y2={by + offset} />)}</g>;
        })}
        {blocks.map((block, index) => <Cuboid key={index} {...block} />)}
      </motion.g>
    </svg>
  </div>;
}
