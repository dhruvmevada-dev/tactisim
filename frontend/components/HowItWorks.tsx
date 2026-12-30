import type { Moment, Option, Result, Setup } from '@/lib/api';
import { letter, pct, points } from '@/lib/format';

interface Props { moment: Moment; setup: Setup; option?: Option; result: Result | null; scanned: number; opponent: string }

export default function HowItWorks({ moment: m, setup, option: o, result: r, scanned, opponent }: Props) {
  const to = letter(setup.pick), wait = 'Calculating…', goals = (v: number, runs: number) => Math.round(v * runs).toLocaleString('en');
  const steps = [
    ['Rebuild the moment', 'Every pass has a snapshot of the players in camera view. It becomes a pitch map in metres.', `${m.mates.length + 1} of ${m.team} and ${m.opps.length} of ${opponent} visible`],
    ['Find what mattered', 'Each open-play pass is compared with the best realistic option. Turnovers are ranked by the threat the opponent gained in the next 10 seconds.',
      `${scanned} passes scanned. This one: ${m.kind.toLowerCase()}, ${m.kind === 'Missed pass' ? `better option worth ${points(m.gap)} points` : `${opponent} reached a ${pct(m.threat)} chance`}`],
    ['Estimate each pass', 'A logistic regression uses distance, direction, pressure, the gap in the passing lane and the nearest defenders.', o ? `To ${to}: ${o.distance.toFixed(0)} m, nearest defender ${o.defender.toFixed(1)} m from the target, ${pct(o.arrives, 0)} to arrive` : wait],
    ['Value the position', 'The pitch is split into 96 zones. Real possessions show how often each zone leads to a goal, or to a counterattack.', o ? `${to}'s zone: ${m.team} score ${pct(o.goal)}, ${opponent} ${pct(o.against)}` : wait],
    ['Simulate the possession', 'Play moves zone by zone until a shot, a loss or 15 actions. A loss gives the opponent one counterattack.', r ? `${r.runs.toLocaleString('en')} runs each: ${goals(r.real.goal, r.runs)} goals for the real pass, ${goals(r.alternative.goal, r.runs)} for the alternative` : wait],
    ['Convert to match odds', 'Remaining goals follow a Poisson model, given the score and minute. A win means leading after normal or extra time, before any shootout. One decision rarely moves this far.', r ? `Win chance ${pct(r.real.win)} to ${pct(r.alternative.win)}` : wait],
  ];
  return (
    <section className="rule">
      <h2>How it works</h2>
      <p className="soft">The highlighted line under each step is the live value for the moment you have open.</p>
      <div className="steps">{steps.map(([title, text, value]) => <div key={title}><h3>{title}</h3><p>{text}</p><output>{value}</output></div>)}</div>
    </section>
  );
}
