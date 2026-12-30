import type { Moment, Option, Result, Setup } from '@/lib/api';
import { letter, pct, points } from '@/lib/format';

interface Props { moment: Moment; setup: Setup; options: Option[]; result: Result | null; opponent: string; onPick(index: number): void }

export default function Analysis({ moment, setup, options, result, opponent, onPick }: Props) {
  return (
    <section className="cols">
      <div>
        <h2>Passing options</h2>
        <p className="soft">Net value is the chance {moment.team} score minus the chance {opponent} score from the next counterattack.</p>
        <table id="options">
          <thead><tr><th>Pass to</th><th>Arrives</th><th>Goal if it does</th><th>Net value</th></tr></thead>
          <tbody>
            {[...options].sort((a, b) => b.value - a.value).map(o => (
              <tr key={o.index} className={o.index === setup.pick ? 'on' : ''}>
                <td><button onClick={() => onPick(o.index)}>Player {letter(o.index)}</button><small> {[o.index === moment.target && 'real target', o.offside && 'offside'].filter(Boolean).join(', ')}</small></td>
                <td>{pct(o.arrives, 0)}</td><td>{pct(o.goal)}</td><td>{points(o.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Goal chances and net values are percentages. The suggested pass is the best onside option with at least a 60% chance of arriving. Offside is judged from visible defenders only.</small>
      </div>
      <div><h2>Simulated result</h2><div aria-live="polite">{result ? <Outcome r={result} team={moment.team} opponent={opponent} /> : <p>Calculating…</p>}</div></div>
    </section>
  );
}

function Outcome({ r, team, opponent }: { r: Result; team: string; opponent: string }) {
  const a = r.real, b = r.alternative, max = Math.max(a.goal, b.goal, a.against, b.against, 0.01);
  const bar = (name: string, v: number, alt = '') => (
    <div className="meter"><span>{name}</span><span><i className={alt} style={{ width: `${(v / max) * 100}%` }} /></span><span>{pct(v)}</span></div>
  );
  return <>
    <p className="big">{points(r.gain)} pts</p>
    <p>net goal chance for {team}, likely range {points(r.low, 2)} to {points(r.high, 2)}</p>
    <h3 className="gap">{team} score</h3>{bar('Real pass', a.goal)}{bar('Alternative', b.goal, 'alt')}
    <h3 className="gap">{opponent} score on the counter</h3>{bar('Real pass', a.against)}{bar('Alternative', b.against, 'alt')}
    <p className="gap">{team} win: <b>{pct(a.win)}</b> with the real pass, <b>{pct(b.win)}</b> with the alternative.</p>
    <p id="why">{r.explanation}</p>
  </>;
}
