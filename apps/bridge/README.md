# Tidtakerbro (Omega Quantum)

Kjøres på en PC ved tidtakingen.

```bash
npm install && npm run build -w @livredning/core && npm run build -w @livredning/bridge
cd apps/bridge
cp bridge.config.example.json bridge.config.json   # sett mappene Quantum bruker
node dist/cli.js login                             # funksjonær på stevnet, kode på e-post
node dist/cli.js meet <stevne-id>
node dist/cli.js run
```

- **Startlister:** broen skriver `<stevne>_startliste.lef` (Lenex, som Quantum importerer) og en CSV i `startlistDir`. Filene skrives på nytt når heat eller baner endres.
- **Resultater:** Lenex- eller CSV-filer som dukker opp i `resultDir`, leses og kobles til påmeldingene via øvelsesnummer, heat og bane. CSV-formatet er `øvelse;heat;bane;tid;status;mellomtider…`.
- **Frakoblet:** alt skrives først til `data/queue.jsonl` og sendes når nettet er tilbake. Resultater som er låst eller godkjent, blir aldri overskrevet.
- **OSM6 seriell (valgfritt):** krever `npm install serialport`. Protokollen varierer mellom anlegg, så sett `serialPattern` (et regex med gruppene `lane` og `time`) og test med `node dist/cli.js serial-test` før stevnet. Tidene havner på heatet som står som «I gang» i sekretariatet.
