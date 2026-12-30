'use client';

import { useId, useRef, type PointerEvent } from 'react';
import type { Moment, Setup } from '@/lib/api';
import { letter } from '@/lib/format';
import type { Drag } from './Viewer';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Part of the pitch that holds every player, always in the same shape. */
function frame(m: Moment): [number, number, number, number] {
  const all = [m.ball, m.end, ...m.mates, ...m.opps];
  const span = (k: 0 | 1) => { const v = all.map(p => p[k]); return [Math.min(...v) - 4, Math.max(...v) + 4]; };
  const [x0, x1] = span(0), [y0, y1] = span(1);
  const w = clamp(Math.max(x1 - x0, (y1 - y0) * 0.92), 38, 109), h = Math.min(w / 0.92, 72);
  return [clamp((x0 + x1 - w) / 2, -2, 107 - w), clamp((y0 + y1 - h) / 2, -2, 70 - h), w, h];
}

interface Props { moment: Moment; setup: Setup; end?: [number, number]; drag?: Drag; onPick?(index: number): void }

export default function Pitch({ moment, setup, end, drag, onPick }: Props) {
  const id = useId(), svg = useRef<SVGSVGElement>(null);
  const held = useRef<{ list: 'mates' | 'opps'; i: number; x: number; y: number; moved: boolean }>(null);
  const view = frame(moment), k = view[2] / 70, edit = !!drag, color = edit ? '#ffd23f' : '#fff';
  const [bx, by] = moment.ball, to = end ?? setup.mates[setup.pick], length = Math.hypot(to[0] - bx, to[1] - by) || 1, cut = Math.max(length - 2.2 * k, 0) / length;

  const point = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
  const down = (e: PointerEvent) => {
    const p = point(e);
    const near = (['mates', 'opps'] as const).flatMap(list => setup[list].map((q, i) => ({ list, i, d: Math.hypot(q[0] - p.x, q[1] - p.y) }))).sort((a, b) => a.d - b.d)[0];
    if (near.d > 3.6 * k) return;
    held.current = { list: near.list, i: near.i, x: e.clientX, y: e.clientY, moved: false };
    svg.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const h = held.current;
    if (!h || (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 5)) return;
    if (!h.moved) { h.moved = true; drag!.grab(); }
    const p = point(e);
    drag!.move(h.list, h.i, clamp(p.x, 1, 104), clamp(p.y, 1, 67));
  };
  const up = (e: PointerEvent) => {
    const h = held.current;
    held.current = null;
    if (h?.moved) drag!.drop();
    else if (h?.list === 'mates' && e.type === 'pointerup') onPick!(h.i);
  };

  const dot = (x: number, y: number, fill: string, stroke: string, text = '') => <>
    <circle cx={x} cy={y} r={1.75 * k} fill={fill} stroke={stroke} strokeWidth={0.4 * k} />
    {text && <text x={x} y={y + 0.75 * k} textAnchor="middle" fontSize={2.2 * k} fontWeight={800} fill={fill === '#1f5fd0' ? '#fff' : '#10231a'}>{text}</text>}
  </>;

  return (
    <svg ref={svg} className="pitch" viewBox={view.join(' ')} role={edit ? 'group' : 'img'} aria-label={edit ? 'Editable pitch' : 'Pitch showing the real pass'}
      {...(edit && { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up })}>
      <defs><marker id={id} viewBox="0 0 6 6" refX="4" refY="3" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0 0L6 3L0 6z" fill={color} /></marker></defs>
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 10.5} width="10.6" height="68" fill={i % 2 ? '#1a6243' : '#1d6a49'} />)}
      <g fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth=".35">
        <path d="M.5 .5h104v67H.5zM52.5 .5v67M.5 13.8h16.5v40.4H.5M104.5 13.8H88v40.4h16.5M.5 24.8H6v18.4H.5M104.5 24.8H99v18.4h5.5" /><circle cx="52.5" cy="34" r="9.15" />
      </g>
      <path d={`M${bx} ${by}L${bx + (to[0] - bx) * cut} ${by + (to[1] - by) * cut}`} stroke={color} strokeWidth={0.7 * k} strokeDasharray={!edit && !moment.complete ? `${1.4 * k} ${1.2 * k}` : undefined} markerEnd={`url(#${id})`} />
      {setup.opps.map(([x, y, keeper], i) => <g key={i} className={edit ? 'drag' : ''}>{dot(x, y, '#1f5fd0', '#fff', keeper ? 'GK' : '')}</g>)}
      {setup.mates.map(([x, y], i) => (
        <g key={i} {...(edit && { className: 'drag', tabIndex: 0, role: 'button', 'aria-label': `Pass to player ${letter(i)}`, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick!(i); } } })}>
          {dot(x, y, edit && i === setup.pick ? '#ffd23f' : '#fff', '#10231a', letter(i))}
        </g>
      ))}
      {dot(bx, by, '#10231a', '#fff')}
      <circle cx={bx} cy={by} r={0.9 * k} fill="#fff" stroke="#10231a" strokeWidth={0.25 * k} />
    </svg>
  );
}
