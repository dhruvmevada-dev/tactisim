import type { Moment, Run, Setup, Side } from './api';

export interface StageApi {
  state(): { m: Moment; S: Setup; side: Side };
  sample(): Run;
  opponent(): string;
  letter(index: number): string;
  last(name: string | null): string;
  shotText(outcome: string): string;
  pick(index: number): void;
  grab(list: 'mates' | 'opps', index: number): void;
  move(list: 'mates' | 'opps', index: number, x: number, y: number): void;
  drop(): void;
  onPlay(playing: boolean): void;
  onTime(time: number, length: number, text: string): void;
}

export interface Stage {
  dispose(): void;
  sync(): void;
  stop(): void;
  play(): void;
  draw(): void;
  view(camera: Camera): void;
  /** Jump to a point of the replay, from 0 to 1. */
  seek(position: number): void;
  slow(on: boolean): void;
  zoom(factor: number): void;
  /** Screen position of a player. */
  where(list: 'mates' | 'opps', index: number): [number, number];
}

export type Camera = 'tv' | 'passer' | 'goal' | 'top';
export function makeStage(box: HTMLElement, api: StageApi): Stage;
