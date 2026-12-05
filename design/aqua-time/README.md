# Aqua Time

Aqua Time er et tidtakingsprogram for livredning. Merkevaren skal føles som et godt basseng: rent, klart og presist. Uttrykket er minimalistisk, med én font, få farger og mye luft.

## Logo

Logoen er et rent ordmerke uten symbol: **aqua**time, skrevet sammen i små bokstaver. «aqua» står i Manrope Bold i fargen `deep`, og «time» står i Manrope Regular i fargen `pool`. Kontrasten mellom fet og tynn skrift bærer logoen.

Bruk alltid logofilene i gruppen Logos. Ikke skriv logoen på nytt i tekst.

| Fil | Bruk |
| --- | --- |
| `aquatime-primary.svg` / `.png` | Standard, på hvit eller lys bakgrunn (`surface`, `surface-alt`) |
| `aquatime-on-dark.svg` | På `deep` eller mørke foto: hvit «aqua», `foam` på «time» |
| `aquatime-mono-navy.svg` / `.png` | Én farge, når farge ikke er mulig (stempel, faks, enkel trykk) |
| `aquatime-mono-white.svg` | Én farge hvit, på `pool-strong` eller andre mellommørke flater |

**Regler**

- Fri sone rundt logoen: minst høyden av bokstaven «a» på alle sider.
- Minste bredde: 80 px på skjerm, 20 mm på trykk.
- Ikke strekk, roter, legg skygge på eller bytt farger i logoen.
- Ikke sett `pool`-varianten på `pool`-farget bakgrunn. Bruk mono hvit.

## Farger

| Navn | Token | Hex | Rolle |
| --- | --- | --- | --- |
| Dyphav | `deep` | #0A2540 | Hovedfarge, tekst, mørke flater |
| Basseng | `pool` | #0891B2 | Aksent, «time» i logoen, grafikk |
| Basseng sterk | `pool-strong` | #0E7490 | Lenker, knapper, liten aksenttekst |
| Skum | `foam` | #67E8F9 | Aksent på mørk bakgrunn |

Fordel fargene omtrent slik: mye hvitt og `surface-alt`, tekst i `deep`, og `pool` sparsomt som aksent. `pool` har 3,7:1 mot hvitt og brukes derfor bare til grafikk og tekst fra 24 px. Til mindre tekst og knapper brukes `pool-strong`.

## Typografi

Én familie: **Manrope** (Regular 400, Medium 500, Bold 700). Overskrifter står i Bold med litt tett sperring. Brødtekst står i Regular. Etiketter står i Medium, store bokstaver og med sperring på 0,12em.

Tider og resultater vises i stilen `timer`, for eksempel **1:02,47**. Skriv tider med komma foran hundredelene, slik det er vanlig i norsk svømming og livredning.

## Tone

Kort, saklig og rolig. Skriv for funksjonærer på bassengkanten: korte etiketter («Start», «Heat 3», «Bane 4»), tall først og ingen utropstegn.

## Form og flater

- Avrunding: `radius-sm` for knapper og felt, `radius-lg` for kort og app-ikon.
- Ingen skygger og ingen fargeoverganger. Flater skilles med `surface-alt` eller en `line`-kant.
- Luft: `space-8` mellom kort, `space-16` ytre marg på plakater og sider.

## Ikoner

Det finnes ikke noe eget ikonsett ennå. Bruk enkle strekikoner med 2 px strek i `ink` eller `pool-strong`, med runde ender.
