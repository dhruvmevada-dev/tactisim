'use client';

import { useEffect, useRef, useState } from 'react';
import type { Match, Moment } from '@/lib/api';
import { clock, last, shotText } from '@/lib/format';

const STARTS: Record<number, number> = { 1: 0, 2: 45, 3: 90, 4: 105 };
const order = (a: { period: number; m: number }, b: { period: number; m: number }) => a.period - b.period || a.m - b.m;
const minute = (s: { period: number; m: number }) => clock({ period: s.period, minute: Math.floor(s.m) });

export function useWidth<T extends Element>() {
  const ref = useRef<T>(null), [width, setWidth] = useState(0);
  useEffect(() => {
    const size = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    if (ref.current) size.observe(ref.current);
    return () => size.disconnect();
  }, []);
  return [ref, width] as const;
}

export function Tip({ tip }: { tip: { x: number; y: number; text: string } | null }) {
  return tip && <div id="tip" style={{ display: 'block', left: Math.max(8, Math.min(tip.x + 12, innerWidth - 250)), top: tip.y - 54 }}>{tip.text}</div>;
}

export default function MatchChart({ match, moments }: { match: Match; moments: Moment[] }) {
  const [ref, W] = useWidth<SVGSVGElement>();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const shots = [...match.shots].sort(order), notes = match.notes;

  // Lay periods end to end, so first-half stoppage time does not overlap the second half.
  const events = [...shots, ...notes], offset: Record<number, number> = {};
  let end = 0;
  for (const p of [1, 2, 3, 4]) {
    const own = events.filter(e => e.period === p);
    if (p > 2 && !own.length) break;
    offset[p] = end;
    end += Math.max(p < 3 ? 47 : 15, ...own.map(e => e.m - STARTS[p] + 1));
  }
  const H = Math.max(240, Math.min(340, W * 0.4));
  const total = (t: string) => shots.reduce((sum, s) => sum + (s.team === t ? s.xg : 0), 0);
  const top = Math.max(1, Math.ceil(Math.max(total(match.home), total(match.away)) + 0.15)), step = top > 4 ? 2 : 1;
  const label = Math.min(110, W * 0.26);
  const x = (s: { period: number; m: number }) => 34 + ((offset[s.period] + s.m - STARTS[s.period]) / end) * (W - 34 - label), right = W - label;
  const y = (v: number) => H - 28 - (v / top) * (H - 52);
  const ends = [match.home, match.away].map(t => y(total(t)));
  if (Math.abs(ends[0] - ends[1]) < 18) { const up = ends[0] <= ends[1] ? 0 : 1, mid = (ends[0] + ends[1]) / 2; ends[up] = mid - 9; ends[1 - up] = mid + 9; }

  return (
    <section className="rule">
      <h2>How the chances built up</h2>
      <p className="soft">Running total of expected goals. Large dots are goals, small dots are other shots. Dashed lines mark the moments above.</p>
      <svg ref={ref} height={H} viewBox={`0 0 ${W || 1} ${H}`} role="img" aria-label={`Cumulative expected goals for ${match.home} and ${match.away}`} onPointerLeave={() => setTip(null)}>
        {W > 0 && <>
          {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map(v => <g key={v}><path d={`M34 ${y(v)}H${right}`} stroke="var(--line)" /><text x="24" y={y(v) + 5} textAnchor="end" fontSize="13" fill="var(--soft)">{v}</text></g>)}
          {[['Kick-off', 1], ['Half-time', 2], ['Extra time', 3]].map(([text, p]) => offset[p as number] !== undefined && <text key={text} x={x({ period: p as number, m: STARTS[p as number] })} y={H - 8} textAnchor={p === 1 ? 'start' : 'middle'} fontSize="13" fill="var(--soft)">{text}</text>)}
          {moments.map(m => { const v = x({ period: m.period, m: m.minute + m.second / 60 }); return <path key={m.id} d={`M${v} ${y(top)}V${y(0)}`} stroke="var(--soft)" strokeDasharray="3 4" opacity=".7" />; })}
          {[match.home, match.away].map((team, side) => {
            const color = side ? 'var(--blue)' : 'var(--ink)';
            let sum = 0;
            const points = shots.filter(s => s.team === team).map(s => ({ ...s, sum: (sum += s.xg) }));
            return <g key={team}>
              <path d={`M34 ${y(0)}${points.map(s => `H${x(s)}V${y(s.sum)}`).join('')}H${right}`} fill="none" stroke={color} strokeWidth="2" />
              <text x={right + 6} y={ends[side] + 5} fontSize="14" fontWeight="600" fill="var(--ink)">{team}</text>
              {points.map((s, i) => <g key={i} onPointerMove={e => setTip({ x: e.clientX, y: e.clientY, text: `${minute(s)} ${s.player}: ${shotText(s.outcome)}, ${s.xg.toFixed(2)} xG` })}>
                <circle cx={x(s)} cy={y(s.sum)} r="12" fill="transparent" /><circle cx={x(s)} cy={y(s.sum)} r={s.goal ? 7 : 4} fill={color} stroke="var(--bg)" strokeWidth="2" />
              </g>)}
            </g>;
          })}
        </>}
      </svg>
      <Tip tip={tip} />
      <p className="goals">{shots.filter(s => s.goal).map((s, i) => <span key={i}><b>{minute(s)}</b> {last(s.player)} ({s.team})</span>)}</p>
      <details>
        <summary>Shots, substitutions and shape changes</summary>
        <table><thead><tr><th>Minute</th><th>Team</th><th>Event</th><th>xG</th></tr></thead><tbody>
          {[...shots.map(s => ({ ...s, text: `${s.player}, ${s.type === 'Open Play' ? 'shot' : s.type.toLowerCase()}: ${shotText(s.outcome)}`, value: s.xg.toFixed(2) })),
            ...notes.map(n => ({ ...n, text: n.kind === 'sub' ? `Substitution: ${n.text}` : `Shape changes to ${n.text}`, value: '' }))].sort(order)
            .map((e, i) => <tr key={i}><td>{minute(e)}</td><td>{e.team}</td><td>{e.text}</td><td>{e.value}</td></tr>)}
        </tbody></table>
      </details>
    </section>
  );
}
