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
