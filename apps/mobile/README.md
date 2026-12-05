# Livredning – mobilapp (Expo)

Live-resultater, rangering, feed og profil, pluss marshal-modus for funksjonærer.

```bash
npm install            # fra roten av repoet
npm run build -w @livredning/core
cd apps/mobile && npx expo start
```

Push-varsler krever et EAS-prosjekt: `npx eas init`, legg prosjekt-ID i `app.json` → `extra.eas.projectId`.
Innlogging bruker engangskode på e-post: i Supabase → Auth → E-postmaler må «Magic Link» inneholde `{{ .Token }}`.
