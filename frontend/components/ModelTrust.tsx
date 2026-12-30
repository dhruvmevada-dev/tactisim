'use client';

import { useState } from 'react';
import type { ModelCheck } from '@/lib/api';
import { pct } from '@/lib/format';
import { Tip, useWidth } from './MatchChart';

export default function ModelTrust({ check: c }: { check: ModelCheck }) {
  const [ref, W] = useWidth<SVGSVGElement>();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const H = Math.min(W * 0.6, 300), x = (v: number) => 40 + v * (W - 60), y = (v: number) => H - 40 - v * (H - 56);
  return (
    <section className="cols rule">
      <div>
        <h2>Can you trust the pass model?</h2>
        <p>It learned from {c.train.toLocaleString('en')} passes at Euro 2020 and Euro 2024, then was tested on {c.test.toLocaleString('en')} at World Cup 2022. Its log loss was {c.logloss.toFixed(2)}, against {c.logloss_base.toFixed(2)} for always guessing the average (lower is better). On the dashed line, predictions match reality.</p>
        <svg ref={ref} height={H} viewBox={`0 0 ${W || 1} ${H || 1}`} role="img" aria-label="Calibration: predicted against actual completion" onPointerLeave={() => setTip(null)}>
          {W > 0 && <>
            {[0, 0.5, 1].map(v => <g key={v} fontSize="13" fill="var(--soft)"><path d={`M40 ${y(v)}H${W - 20}`} stroke="var(--line)" /><text x="34" y={y(v) + 5} textAnchor="end">{v * 100}%</text><text x={x(v)} y={H - 22} textAnchor="middle">{v * 100}%</text></g>)}
            <text x={W / 2} y={H - 4} textAnchor="middle" fontSize="13" fill="var(--soft)">Across: predicted to arrive. Up: did arrive.</text>
            <path d={`M${x(0)} ${y(0)}L${x(1)} ${y(1)}`} stroke="var(--soft)" strokeDasharray="4 4" />
            <path d={`M${c.calibration.map(p => `${x(p[0])} ${y(p[1])}`).join('L')}`} fill="none" stroke="var(--blue)" strokeWidth="2" />
            {c.calibration.map(p => <g key={p[0]} onPointerMove={e => setTip({ x: e.clientX, y: e.clientY, text: `Predicted ${pct(p[0], 0)}, arrived ${pct(p[1], 0)} (${p[2].toLocaleString('en')} passes)` })}>
              <circle cx={x(p[0])} cy={y(p[1])} r="12" fill="transparent" /><circle cx={x(p[0])} cy={y(p[1])} r="4.5" fill="var(--blue)" stroke="var(--bg)" strokeWidth="2" /></g>)}
          </>}
        </svg>
        <Tip tip={tip} />
      </div>
      <div>
        <h2>What it can&apos;t tell you</h2>
        <ul>
          <li>Other players don&apos;t react when you move someone. In the 3D replay they run by simple rules, which the percentages ignore. Only the ball&apos;s real path comes from match data.</li>
          <li>Only players in camera view are known, and the data doesn&apos;t name them. That is why options have letters.</li>
          <li>It compares passes only, so shooting or dribbling is not an option.</li>
          <li>It is probably too optimistic about passes nobody tried, because it learned from passes players chose.</li>
          <li>A failed pass has no recorded target. The target shown is the teammate who best fits its direction.</li>
        </ul>
      </div>
    </section>
  );
}
