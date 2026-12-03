# Siivouksen muutospyynnöt (demo)

Demo siivousyritykselle: asiakas voi siirtää siivouksen tai muuttaa sen sisältöä, ja työnjohtaja
näkee parhaat vapaat siivoojat perusteluineen. Kaikki tiedot ovat keksittyjä.

> Tämä README täydentyy projektin edetessä. Täysi käyttöohje ja ratkaisun kuvaus (KUVAUS.md)
> kirjoitetaan viimeisessä vaiheessa.

## Julkaistu demo

- Osoite: https://siivousdemo.vercel.app
- Pääsykoodi toimitetaan palautuksen mukana. Sitä ei ole tässä repossa.
- Kirjaudu kirjautumissivun pikapainikkeilla:

| Rooli | Sähköposti | Salasana |
|-------|------------|----------|
| Työvuorosuunnittelija | tyonjohtaja@siivousdemo.test | demo-tyonjohtaja |
| Asiakas 1 | asiakas1@siivousdemo.test | demo-asiakas1 |
| Asiakas 2 | asiakas2@siivousdemo.test | demo-asiakas2 |

- Kiireelliset esimerkkitilanteet rakennetaan palautushetken ympärille. Jos ne ovat
  vanhentuneet (käsittelemätön pyyntö, jonka siivous on jo alkanut), demodata palautetaan
  automaattisesti kirjautumisen yhteydessä. "Palauta demodata" (työvuorosuunnittelijan
  sivupalkissa) palauttaa sen milloin tahansa.
- Kaikki tiedot ovat keksittyjä. Kuka tahansa pääsykoodin saanut voi muuttaa demodataa, ja
  "Palauta demodata" palauttaa sen.

### Julkaisu (Vercel ja Supabase)

1. Luo demolle oma Supabase-projekti. Aja migraatiot (`npx supabase link --project-ref <ref>` ja
   `npx supabase db push --remote`, tai GitHub-integraatio julkaisee ne, kun `main` päivitetään).
2. Aja kerran Supabasen SQL-editorissa:
   ```sql
   select public.ensure_demo_users();
   select public.seed_demo(now());
   ```
3. Supabase > Authentication: rekisteröityminen pois päältä, Site URL = Vercelin osoite.
4. Vercel: uusi projekti tästä reposta, Node 22 ja ympäristömuuttujat
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (julkinen avain, ei koskaan
   salaista avainta) ja `DEMO_ACCESS_CODE` (pitkä koodi, esimerkiksi kolme satunnaista sanaa).
5. Aja savutesti julkaistua osoitetta vasten ja paina lopuksi "Palauta demodata":
   ```bash
   E2E_BASE_URL=https://<osoite> E2E_ACCESS_CODE=<koodi> npm run test:e2e
   ```
6. GitHub > Settings > Secrets: `SUPABASE_URL` ja `SUPABASE_PUBLISHABLE_KEY`, jotta
   keep-alive-ajo (`.github/workflows/keepalive.yml`) pitää ilmaisen projektin hereillä.

Jos Supabase-projekti on silti mennyt tauolle, sen saa käyntiin Supabasen hallintapaneelista
(Restore project).

## Paikallinen käyttöönotto

Tarvitset Node.js 22 tai uudemman sekä käynnissä olevan Dockerin.

1. Asenna riippuvuudet:
   ```bash
   npm install
   ```
2. Käynnistä paikallinen Supabase (ensimmäinen käynnistys lataa Docker-kuvat ja kestää hetken):
   ```bash
   npm run db:start
   ```
3. Kopioi `.env.example` tiedostoksi `.env.local` ja täytä arvot komennon `npx supabase status`
   tulosteesta (Project URL ja Publishable key).
4. Käynnistä sovellus:
   ```bash
   npm run dev
   ```
   ja avaa http://localhost:3000. Etusivun pitäisi näyttää "Tietokantayhteys toimii."

## Tarkistukset

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run db:test    # tietokantatestit, paikallinen Supabase käynnissä
npm run test:e2e   # savutesti selaimessa, sovellus käynnissä (npm run dev)
```

Supabase CLI on projektin kehitysriippuvuus, joten sitä käytetään aina komennolla `npx supabase ...`.
