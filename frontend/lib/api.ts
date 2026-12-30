export type Player = [x: number, y: number, keeper: number];
export type Side = 'real' | 'alt';

export interface MatchInfo { id: number; date: string; stage: string; home: string; away: string; home_score: number; away_score: number }
export interface Shot { m: number; period: number; team: string; player: string; xg: number; goal: boolean; outcome: string; type: string }
export interface Note { m: number; period: number; team: string; kind: 'sub' | 'shape'; text: string }
export interface Match extends MatchInfo { shots: Shot[]; notes: Note[] }
export interface Step { t: number; x: number; y: number; own: boolean; type: string; player: string; outcome?: string; end?: [number, number, number]; high?: 1 }
export interface Moment {
  id: string; kind: 'Missed pass' | 'Dangerous turnover'; period: number; minute: number; second: number; team: string;
  player: string; receiver: string | null; complete: boolean; pressure: boolean; height: string;
  ball: [number, number]; end: [number, number]; target: number; best: number; mates: Player[]; opps: Player[];
  after: Step[]; gap: number; threat: number;
}
export interface Setup { mates: Player[]; opps: Player[]; pick: number }
export interface Option { index: number; arrives: number; goal: number; against: number; value: number; offside: boolean; distance: number; defender: number }
export interface Branch { arrives: number; goal: number; against: number; win: number; danger: number }
export interface Result { real: Branch; alternative: Branch; gain: number; low: number; high: number; runs: number; explanation: string }
export interface Scored { options: Option[]; suggested: number | null }
export interface Run { trail: number[]; end: 'goal' | 'miss' | 'lost' | 'time' | 'pass lost' }
export interface ModelCheck { train: number; test: number; logloss: number; logloss_base: number; calibration: [number, number, number][] }

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, body === undefined ? { signal } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  if (!response.ok) {
    const detail = await response.json().then(d => d.detail, () => null);
    throw new Error(typeof detail === 'string' ? detail : 'The analysis server did not answer. Is the backend running?');
  }
  return response.json();
}

const seed = () => Math.floor(Math.random() * 2 ** 32);
export const api = {
  matches: () => call<MatchInfo[]>('/matches'),
  model: () => call<ModelCheck>('/model'),
  match: (id: number, signal: AbortSignal) => call<Match>(`/matches/${id}`, undefined, signal),
  moments: (id: number, team: string, signal: AbortSignal) =>
    call<{ scanned: number; moments: Moment[] }>(`/matches/${id}/moments?team=${encodeURIComponent(team)}`, undefined, signal),
  options: (id: string, { mates, opps }: Setup, signal: AbortSignal) => call<Scored>(`/moments/${id}/options`, { mates, opps }, signal),
  simulate: (id: string, setup: Setup, signal: AbortSignal, fresh = false) =>
    call<Scored & { result: Result }>(`/moments/${id}/simulate`, { ...setup, seed: fresh ? seed() : 1 }, signal),
  run: (id: string, setup: Setup, goalOnly = false) => call<Run>(`/moments/${id}/run`, { ...setup, seed: seed(), goal_only: goalOnly }),
};
