'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Match, type MatchInfo, type ModelCheck, type Moment, type Option, type Player, type Result, type Setup } from '@/lib/api';
import { clock, last, opponentOf, pct, points } from '@/lib/format';
import Analysis from './Analysis';
import HowItWorks from './HowItWorks';
import MatchChart from './MatchChart';
import ModelTrust from './ModelTrust';
import Report from './Report';
import Viewer from './Viewer';

const DEMO = 3857284;
const copy = (players: Player[]) => players.map(p => [...p] as Player);
const fresh = (m: Moment): Setup => ({ mates: copy(m.mates), opps: copy(m.opps), pick: m.best });
type List = 'mates' | 'opps';

export default function MatchLab() {
  const [matches, setMatches] = useState<MatchInfo[]>([]);
  const [chosen, setChosen] = useState<{ id: number; team: string }>();
  const [match, setMatch] = useState<Match>();
  const [found, setFound] = useState<{ scanned: number; moments: Moment[] }>();
  const [moment, setMoment] = useState<Moment>();
  const [setup, setSetup] = useState<Setup>();
  const [past, setPast] = useState<Setup[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [check, setCheck] = useState<ModelCheck>();
  const [error, setError] = useState('');

  const fail = useCallback((e: unknown) => {
    if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : String(e));
  }, []);

  useEffect(() => {
    Promise.all([api.matches(), api.model()]).then(([list, model]) => {
      setMatches(list); setCheck(model);
      const first = list.find(m => m.id === DEMO) ?? list[0];
      if (first) setChosen({ id: first.id, team: first.home });
    }).catch(fail);
  }, [fail]);

  // Only the latest calculation counts: each request cancels the one before it.
  const request = useRef<AbortController>(undefined);
  const next = () => {
    request.current?.abort();
    request.current = new AbortController();
    return request.current.signal;
  };
  const simulate = useCallback((m: Moment, s: Setup, newSeed = false) => {
    api.simulate(m.id, s, next(), newSeed).then(r => { setOptions(r.options); setSuggested(r.suggested); setResult(r.result); setError(''); }).catch(fail);
  }, [fail]);

  const open = useCallback((m: Moment) => {
    const s = fresh(m);
    setMoment(m); setSetup(s); setPast([]); setOptions([]); setResult(null);
    simulate(m, s);
  }, [simulate]);

  useEffect(() => {
    if (!chosen) return;
    const stop = new AbortController();
    Promise.all([api.match(chosen.id, stop.signal), api.moments(chosen.id, chosen.team, stop.signal)]).then(([info, list]) => {
      setMatch(info); setFound(list); setError('');
      if (list.moments[0]) open(list.moments[0]);
      else { setMoment(undefined); setSetup(undefined); }
    }).catch(fail);
    return () => stop.abort();
  }, [chosen, open, fail]);

  const change = (s: Setup) => { if (moment) { setSetup(s); simulate(moment, s); } };

  // Dragging: scores follow the player live, the simulation runs on release.
  const live = useRef<Setup>(undefined);
  const timer = useRef(0);
  const drag = {
    grab: () => { if (setup) { live.current = setup; setPast(p => [...p, setup]); setResult(null); } },
    move: (list: List, i: number, x: number, y: number) => {
      const from = live.current;
      if (!from || !moment) return;
      const players = copy(from[list]);
      players[i] = [x, y, players[i][2]];
      live.current = { ...from, [list]: players };
      setSetup(live.current);
      if (!timer.current) timer.current = window.setTimeout(() => {
        timer.current = 0;
        if (live.current) api.options(moment.id, live.current, next()).then(r => { setOptions(r.options); setSuggested(r.suggested); }).catch(fail);
      }, 60);
    },
    drop: () => {
      clearTimeout(timer.current); timer.current = 0;
      if (live.current) change(live.current);
      live.current = undefined;
    },
  };
  const undo = () => {
    const before = past.at(-1);
    if (before && setup) { setPast(past.slice(0, -1)); change({ ...before, pick: setup.pick }); }
  };

  if (!match || !chosen || !found) {
    return <header><div><h1>TactiSim</h1><p role="status">{error || 'Loading the match…'}</p></div></header>;
  }
  const team = moment?.team ?? chosen.team, opponent = opponentOf(match, team);
  const xg = (t: string) => match.shots.reduce((sum, s) => sum + (s.team === t ? s.xg : 0), 0);

  return (
    <main>
      <header>
        <div>
          <h1>Change the pass, see what might have followed</h1>
          <p>Open a moment, try a different pass or move a player, and see how the odds shift. Results are estimates, not a replay of what would have happened.</p>
          <div className="choose">
            <label htmlFor="match">Match</label>
            <select id="match" value={chosen.id} onChange={e => { const m = matches.find(q => q.id === +e.target.value); if (m) setChosen({ id: m.id, team: m.home }); }}>
              {matches.map(m => <option key={m.id} value={m.id}>{m.home} {m.home_score}–{m.away_score} {m.away} ({m.stage})</option>)}
            </select>
            <label htmlFor="team">Team</label>
            <select id="team" value={chosen.team} onChange={e => setChosen({ ...chosen, team: e.target.value })}>
              <option>{match.home}</option><option>{match.away}</option>
            </select>
          </div>
        </div>
        <div><div className="score">{match.home}<b>{match.home_score}–{match.away_score}</b>{match.away}</div><small>Expected goals {xg(match.home).toFixed(2)} to {xg(match.away).toFixed(2)}</small></div>
      </header>

      <section id="lab">
        {error && <p className="error" role="alert">{error}</p>}
        <div id="moments">
          {found.moments.map(m => (
            <button key={m.id} aria-pressed={m.id === moment?.id} onClick={() => open(m)}>
              <b>{clock(m)}</b><span>{last(m.player)}</span>
              <small>{m.kind}<br />{m.kind === 'Missed pass' ? `better pass: ${points(m.gap)} pts` : `gave ${opponent} ${pct(m.threat)}`}</small>
            </button>
          ))}
        </div>
        {moment && setup ? (
          <Viewer moment={moment} setup={setup} option={options[setup.pick]} opponent={opponent} drag={drag} canUndo={past.length > 0}
            onPick={pick => change({ ...setup, pick })} onUndo={undo} onReset={() => open(moment)} onError={fail}
            onSuggest={() => { if (suggested !== null) change({ ...setup, pick: suggested }); }} onSimulate={() => simulate(moment, setup, true)} />
        ) : <p>No clear moments found for {chosen.team} in this match. Try the other team.</p>}
      </section>

      {moment && setup && <Analysis moment={moment} setup={setup} options={options} result={result} opponent={opponent} onPick={pick => change({ ...setup, pick })} />}
      <MatchChart match={match} moments={found.moments} />
      {moment && setup && <HowItWorks moment={moment} setup={setup} option={options[setup.pick]} result={result} scanned={found.scanned} opponent={opponent} />}
      {check && <ModelTrust check={check} />}
      {moment && setup && <Report match={match} moment={moment} setup={setup} moved={past.length > 0} result={result} opponent={opponent} />}
      <footer>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/logo" alt="StatsBomb" className="logo" />
        Match and position data: <a href="https://github.com/statsbomb/open-data">StatsBomb Open Data</a>. Non-commercial portfolio project. {match.stage}, {match.date}.
      </footer>
    </main>
  );
}
