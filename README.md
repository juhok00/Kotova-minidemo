# Siivouksen muutospyynnöt (demo)

Demo siivousyritykselle: asiakas voi siirtää siivouksen tai muuttaa sen sisältöä, ja työnjohtaja
näkee parhaat vapaat siivoojat perusteluineen. Kaikki tiedot ovat keksittyjä.

> Tämä README täydentyy projektin edetessä (demotunnukset, testaus, julkaisu).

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
```

Supabase CLI on projektin kehitysriippuvuus, joten sitä käytetään aina komennolla `npx supabase ...`.
