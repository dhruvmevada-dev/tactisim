'use client';

import { useState } from 'react';
import type { Match, Moment, Result, Setup } from '@/lib/api';
import { report } from '@/lib/format';

interface Props { match: Match; moment: Moment; setup: Setup; moved: boolean; result: Result | null; opponent: string }

export default function Report({ match, moment, setup, moved, result, opponent }: Props) {
  const [note, setNote] = useState('');
  const text = result ? report(match, moment, setup, moved, result, opponent) : '';
  const save = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `tactisim-${moment.id}.txt` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="rule">
      <h2>Match report</h2>
      <p className="soft">Covers the moment and alternative you have open.</p>
      <pre id="report">{text || 'Calculating…'}</pre>
      <div className="bar">
        <button disabled={!text} onClick={save}>Download report</button>
        <button disabled={!text} onClick={() => navigator.clipboard.writeText(text).then(() => setNote('Copied'), () => setNote('Copy was blocked. Select the text instead.'))}>Copy report</button>
        <small aria-live="polite">{note}</small>
      </div>
    </section>
  );
}
