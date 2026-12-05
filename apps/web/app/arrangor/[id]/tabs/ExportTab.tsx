'use client';
import { useState } from 'react';
import Link from 'next/link';
import { buildLenex, buildLxf, validateLenex, type LenexIssue } from '@livredning/core';
import { meetToLenex, download } from '@/lib/meetData';
import type { TabProps } from '../OrganizerMeet';

export function ExportTab({ data }: TabProps) {
  const [issues, setIssues] = useState<LenexIssue[] | null>(null);
  const base = data.meet.name.replace(/[^\wæøåÆØÅ-]+/g, '_');
  function exp(kind: 'invitation' | 'entries' | 'results', zip: boolean) {
    const doc = meetToLenex(data, { entries: kind !== 'invitation', results: kind === 'results' });
    const problems = validateLenex(doc);
    setIssues(problems);
    if (problems.some((p) => p.level === 'error')) return;
    const xml = buildLenex(doc);
    const name = `${base}_${kind}`;
    if (zip) download(`${name}.lxf`, buildLxf(xml, `${name}.lef`) as BlobPart, 'application/zip');
    else download(`${name}.lef`, xml, 'application/xml');
  }
  return (
    <div className="grid cols-2">
      <section className="card">
        <h2>Lenex 3.0</h2>
        <p className="small muted">Hver fil sjekkes mot Lenex-spesifikasjonen før den lastes ned. Livredningsøvelser skrives som egendefinerte øvelser (stroke «UNKNOWN» med egen kode).</p>
        {(['invitation', 'entries', 'results'] as const).map((k) => (
          <div key={k} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <span>{k === 'invitation' ? 'Stevneinvitasjon med øvelser' : k === 'entries' ? 'Påmeldinger og startlister' : 'Resultater med mellomtider'}</span>
            <span className="row"><button className="btn small" onClick={() => exp(k, false)}>.lef</button><button className="btn small" onClick={() => exp(k, true)}>.lxf</button></span>
          </div>
        ))}
        {issues && (issues.length ? <ul className="small" style={{ marginTop: 12 }}>{issues.map((i, n) => <li key={n} className={i.level === 'error' ? 'alert error' : 'alert warn'} style={{ marginTop: 4 }}>{i.message}</li>)}</ul>
          : <p className="alert ok" style={{ marginTop: 12 }}>Filen er gyldig.</p>)}
      </section>
      <section className="card">
        <h2>Utskrift og PDF</h2>
        <p className="small muted">Åpne og velg «Skriv ut» → «Lagre som PDF». Nyttig som reserve hvis nettet svikter.</p>
        <div className="stack">
          <Link className="btn" href={`/arrangor/${data.meet.id}/utskrift?type=startliste`} target="_blank">Startlister</Link>
          <Link className="btn" href={`/arrangor/${data.meet.id}/utskrift?type=resultater`} target="_blank">Resultatliste</Link>
          <Link className="btn" href={`/arrangor/${data.meet.id}/utskrift?type=lagleder`} target="_blank">Oversikt per klubb</Link>
        </div>
      </section>
    </div>
  );
}
