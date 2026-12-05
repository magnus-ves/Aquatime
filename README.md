# Aqua Time

Stevneavvikling, live-resultater og nasjonal rangering for livredning i Norge: basseng og strand.

Merkevaren (logoer, farger, Manrope og tokens) ligger i `design/aqua-time/`. Webappen bruker filene fra `apps/web/public/brand` og `apps/web/public/fonts`.

| Del | Mappe | Hva |
|---|---|---|
| Database | `supabase/` | Postgres-skjema, RLS, rangerings-RPC-er, import og edge-funksjoner (Vipps, push) |
| Kjerne | `packages/core` | Tider, ILS-seeding, Lenex 3.0 og CSV, poeng og regler for barn og samtykke (delt av alle deler) |
| Web | `apps/web` | Next.js: offentlige sider, storskjerm og grafikk, lagleder, arrangør, sekretariat, marshal og NLS-admin |
| Mobil | `apps/mobile` | Expo: live, rangering, feed med bilder, profil med push-varsler og marshal-modus |
| Tidtakerbro | `apps/bridge` | Node-CLI ved Omega Quantum: skriver startlister, leser resultatfiler og har en lokal kø når nettet faller ut |

## Kom i gang

```bash
npm install
npm run build -w @livredning/core
npm run dev                      # web på http://localhost:3000
npm test                         # kjerne og tidtakerbro
npm run db:test                  # skjema og RLS mot lokal Postgres 16
```

Supabase-prosjektet ligger i EU (eu-north-1). URL og publiserbar nøkkel står som standard i `apps/web/lib/config.ts`;
de kan overstyres med `NEXT_PUBLIC_SUPABASE_URL` og `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

### Første NLS-administrator

Logg inn én gang på nettsiden, og kjør dette i Supabase SQL-editoren:

```sql
update profiles set is_nls_admin = true where id = (select id from auth.users where email = 'navn@nls.no');
```

Etter det gir du andre tilgang under **Administrasjon → Administratorer**.

### Innstillinger i Supabase

- **Auth → URL Configuration:** legg nettadressen til webappen og `aquatime://` i Redirect URLs.
- **Auth → E-postmaler → Magic Link:** ta med `{{ .Token }}`, slik at mobilappen og tidtakerbroen kan logge inn med kode.
- **Edge Functions → Secrets (Vipps):** `VIPPS_CLIENT_ID`, `VIPPS_CLIENT_SECRET`, `VIPPS_SUBSCRIPTION_KEY`, `VIPPS_MSN` og `VIPPS_ENV` (`test` eller `prod`). Til de er satt, viser appen faktura som eneste betalingsvalg.

## Stevneflyt

1. **Arrangør** oppretter stevnet, setter opp programmet og legger til funksjonærer (`/arrangor`).
2. **Lagleder** melder på utøvere og lag og betaler med Vipps eller faktura (`/lagleder`). Barn under 13 må ha samtykke fra foresatte.
3. **Heat og seeding** etter ILS-regler. Neste runde lages fra forsøk eller strandheat.
4. **Marshal** sjekker inn utøvere og kaller opp heatet. Følgere får push-varsel.
5. **Sekretariat** fører tider, plasser og DSQ (`/sekretariat/<id>`). Resultatene lagres lokalt om nettet faller ut. Tidtakerbroen fyller inn tider fra Quantum automatisk.
6. **Live** på `/stevner/<id>`, storskjerm og grafikk for strømming.
7. Arrangøren **låser** resultatlisten, og **NLS godkjenner** under `/admin`. Resultatene går da inn i rangeringen, og mulige norske rekorder flagges for vurdering.

## Personvern

- Navn og resultater er offentlige bare gjennom visningene `athletes_public` og `results_public`. Visningene viser navnet slik utøveren har valgt og skjuler plassering for barn til og med 10 år, som aldri rangeres.
- Bilder komprimeres og kodes på nytt før opplasting, slik at posisjonsdata fjernes. De lagres i EU. Tagging krever samtykke, og under 15 år må både barnet og foreldrene si ja.
- Den som er på et bilde, kan be om å bli fjernet. Innlegget skjules da til NLS har sett på det.
