import type { Moment, Result, Run, Setup, Match } from './api';

export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
export const points = (v: number, digits = 1) => {
  const s = (v * 100).toFixed(digits);
  return (+s > 0 ? '+' : +s < 0 ? '−' : '') + Math.abs(+s).toFixed(digits);
};
export const letter = (i: number) => String.fromCharCode(65 + i);
/** Surname, keeping particles: "Ángel Di María" gives "Di María". */
export const last = (name: string | null) => name?.match(/(?:\b(?:Di|De|Van|Von|Al|El|Dos|Ter)\s+)?\S+$/i)?.[0] ?? '';
const LIMIT: Record<number, number> = { 1: 45, 2: 90, 3: 105, 4: 120 };
export const clock = (e: { minute: number; period: number }) => {
  const end = LIMIT[e.period] ?? 120;
  return e.minute >= end ? `${end}+${e.minute - end + 1}'` : `${e.minute + 1}'`;
};
const SHOTS: Record<string, string> = { 'Off T': 'off target', 'Saved Off Target': 'saved', 'Saved to Post': 'saved onto the post', Wayward: 'well off target', Post: 'hit the post' };
export const shotText = (outcome: string) => SHOTS[outcome] ?? outcome.toLowerCase();
export const opponentOf = (match: Match, team: string) => (match.home === team ? match.away : match.home);

export function realText(m: Moment, opponent: string) {
  const shot = m.after.find(a => a.type === 'Shot'), turn = m.after.find(a => !a.own);
  const first = m.complete ? `${m.player} found ${last(m.receiver) || 'a teammate'}.` : `${m.player} tried a pass, probably to ${letter(m.target)}, and lost the ball.`;
  if (shot) return `${first} Within seconds ${shot.own ? m.team : opponent} had a shot: ${shotText(shot.outcome ?? '')}.`;
  if (m.complete) return `${first} The pass was completed.`;
  return `${first} ${turn ? `${last(turn.player)} was first to it for ${opponent}.` : `${m.team} won it back.`}`;
}

export function runText(run: Run, team: string) {
  const n = run.trail.length;
  return `One simulated run: ${{
    goal: `${team} score.`, miss: `${team} shoot but don't score.`, time: `${team} keep the ball.`, 'pass lost': 'the pass is cut out.',
    lost: `${team} lose the ball after ${n} action${n > 1 ? 's' : ''}.`,
  }[run.end]}`;
}

export function report(match: Match, m: Moment, setup: Setup, moved: boolean, r: Result, opponent: string) {
  const a = r.real, b = r.alternative;
  return `TactiSim report: ${match.home} ${match.home_score}–${match.away_score} ${match.away}, World Cup 2022, ${match.stage}
${clock(m)} ${m.kind}, ${m.player}

What happened: ${realText(m, opponent)}
Alternative: pass to player ${letter(setup.pick)}${moved ? ', with players moved by the user' : ''}
Estimated chance the pass arrives: ${pct(a.arrives, 0)} real, ${pct(b.arrives, 0)} alternative
${m.team} score: ${pct(a.goal)} real, ${pct(b.goal)} alternative
${opponent} score on the counter: ${pct(a.against)} real, ${pct(b.against)} alternative
Net change: ${points(r.gain)} points (likely range ${points(r.low, 2)} to ${points(r.high, 2)})
Win chance: ${pct(a.win)} real, ${pct(b.win)} alternative

${r.explanation}

Estimates from ${r.runs.toLocaleString('en')} simulations per option, not certainties. Data: StatsBomb.`;
}
