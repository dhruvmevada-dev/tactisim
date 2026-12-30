'use client';

import { useEffect, useRef, useState } from 'react';
import { api, type Moment, type Option, type Run, type Setup, type Side } from '@/lib/api';
import { last, letter, pct, realText, runText, shotText } from '@/lib/format';
import type { Camera, Stage } from '@/lib/stage';
import Pitch from './Pitch';

export interface Drag {
  grab(): void;
  move(list: 'mates' | 'opps', index: number, x: number, y: number): void;
  drop(): void;
}
interface Props {
  moment: Moment; setup: Setup; option?: Option; opponent: string; drag: Drag; canUndo: boolean;
  onPick(index: number): void; onUndo(): void; onReset(): void; onSuggest(): void; onSimulate(): void; onError(e: unknown): void;
}
const CAMERAS: [Camera, string][] = [['tv', 'TV'], ['passer', 'Passer'], ['goal', 'Goal'], ['top', 'Top']];
const START = { time: 0, length: 1, text: '' };

export default function Viewer(props: Props) {
  const { moment, setup, option, opponent, onPick, onError } = props;
  const [side, setSide] = useState<Side>('alt');
  const [flat, setFlat] = useState(false);
  const [broken, setBroken] = useState(false);
  const [camera, setCamera] = useState<Camera>('tv');
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(START);
  const [run, setRun] = useState<Run | null>(null);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(undefined);
  const sample = useRef<Run>({ trail: [], end: 'pass lost' });
  // The 3D scene lives outside React, so it reads the latest values from here.
  const latest = useRef({ ...props, side });
  latest.current = { ...props, side };

  useEffect(() => {
    let gone = false;
    (async () => {
      const { makeStage } = await import('@/lib/stage');
      await document.fonts.ready;
      if (gone || !box.current) return;
      stage.current = makeStage(box.current, {
        state: () => ({ m: latest.current.moment, S: latest.current.setup, side: latest.current.side }),
        sample: () => sample.current, opponent: () => latest.current.opponent, letter, last, shotText,
        pick: i => { setSide('alt'); latest.current.onPick(i); },
        grab: () => latest.current.drag.grab(), move: (l, i, x, y) => latest.current.drag.move(l, i, x, y), drop: () => latest.current.drag.drop(),
        onPlay: setPlaying, onTime: (time, length, text) => setNow({ time, length, text }),
      });
      setReady(true);
    })().catch(e => { console.warn(e); setBroken(true); setFlat(true); });
    return () => { gone = true; stage.current?.dispose(); stage.current = undefined; };
  }, []);

  // Show the frozen moment again whenever the situation changes.
  useEffect(() => { setRun(null); if (ready) stage.current?.sync(); }, [moment, setup, side, ready]);

  const play = async (goalOnly = false) => {
    if (playing) return stage.current?.stop();
    const resume = now.time > 0 && now.time < now.length && !goalOnly;
    try {
      if ((side === 'alt' || goalOnly) && !resume) {
        const next = await api.run(moment.id, setup, goalOnly);
        if (latest.current.moment !== moment || latest.current.setup !== setup) return;
        sample.current = next;
        if (side !== 'alt') { setSide('alt'); await new Promise(r => setTimeout(r, 50)); }
        stage.current?.sync();
        setRun(next);
      }
      stage.current?.play();
    } catch (e) { onError(e); }
  };
  const seek = async (position: number) => {
    if (side === 'alt' && !run) {
      try { sample.current = await api.run(moment.id, setup); setRun(sample.current); } catch (e) { return onError(e); }
    }
    stage.current?.seek(position);
  };

  const plan = `${moment.player} passes to ${letter(setup.pick)}.${option ? ` Chance it arrives: ${pct(option.arrives, 0)}.` : ''}${option?.offside ? ' This player looks offside.' : ''}`;
  const real = realText(moment, opponent);
  const caption = side === 'real' ? real : now.time > 0 && run ? runText(run, moment.team) : plan;

  return (
    <>
      <div className="tools">
        {!flat && <>
          <span role="group" aria-label="Version">
            <button aria-pressed={side === 'real'} onClick={() => setSide('real')}>What happened</button>
            <button aria-pressed={side === 'alt'} onClick={() => setSide('alt')}>Your alternative</button>
          </span>
          <span role="group" aria-label="Camera">
            {CAMERAS.map(([id, name]) => <button key={id} aria-pressed={camera === id} onClick={() => { setCamera(id); stage.current?.view(id); }}>{name}</button>)}
          </span>
        </>}
        {!broken && <button className="end" onClick={() => { stage.current?.stop(); setFlat(!flat); }}>{flat ? '3D view' : '2D view'}</button>}
      </div>

      <div hidden={flat}>
        <div id="stage" ref={box}>
          <div id="cap"><b>{now.text || (side === 'alt' ? 'Your alternative' : 'What happened')}</b>{ready ? caption : 'Loading the 3D pitch…'}</div>
          <div className="zoom"><button aria-label="Zoom in" onClick={() => stage.current?.zoom(0.8)}>+</button><button aria-label="Zoom out" onClick={() => stage.current?.zoom(1.25)}>−</button></div>
        </div>
        <div className="time">
          <label htmlFor="seek">Replay</label>
          <input id="seek" type="range" min={0} max={1000} value={(now.time / now.length) * 1000} onChange={e => seek(+e.target.value / 1000)} />
          <span id="clock">{now.time.toFixed(1)} s</span>
        </div>
      </div>
      {flat && <div className="duo">
        <div><h3>What happened</h3><p>{real}</p><Pitch moment={moment} setup={{ ...moment, pick: moment.target }} end={moment.end} /></div>
        <div><h3>Your alternative</h3><p>{plan}</p><Pitch moment={moment} setup={setup} drag={props.drag} onPick={onPick} /></div>
      </div>}

      <div className="bar">
        <button className="go" onClick={props.onSimulate}>Run 10,000 simulations</button>
        {!flat && <>
          <button id="play" onClick={() => play()}>{playing ? 'Pause' : 'Play'}</button>
          <button aria-pressed={slow} onClick={() => { setSlow(!slow); stage.current?.slow(!slow); }}>Slow motion</button>
          <button onClick={() => play(true)} disabled={playing}>Show a run that ends in a goal</button>
        </>}
        <button onClick={props.onSuggest}>Use suggested pass</button>
        <button onClick={props.onUndo} disabled={!props.canUndo}>Undo move</button>
        <button onClick={props.onReset}>Reset</button>
        <small>White is {moment.team}, attacking right. Blue is {opponent}. Tap a lettered player to pass there, or drag anyone except the player on the ball.</small>
        {!flat && <small>Drag the background to turn the camera. Players run by simple rules for illustration only, and the running does not affect the percentages. Figures are larger than life.</small>}
      </div>
    </>
  );
}
