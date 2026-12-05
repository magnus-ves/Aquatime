'use client';
export function PrintButton() {
  return <button className="btn primary" onClick={() => window.print()}>Skriv ut / lagre som PDF</button>;
}
