// The project introduction, written by the user (plan 014). Edit the wording only with the user.
export const INTRO_TITLE = 'Tietoa projektista';

export type IntroSection = {
  heading: string;
  /** Each string is its own line. */
  paragraphs?: readonly string[];
  bullets?: readonly string[];
};

export const INTRO_SECTIONS: readonly IntroSection[] = [
  {
    heading: 'Idea',
    paragraphs: [
      'Siivouskeikkojen muuntelu dynaamisesti. Asiakas voi haluta lyhyellä varoitusajalla siirtää siivouskäyntejä tai vaihtaa siivouksen laajuutta.',
      'Työnjohto/työvuorosuunnittelija tarvitsee näkymän, josta hän näkee ajantasaisen varauskalenterin, keikkoihin määrätyn siivoojan ja vapaaksi ilmoittautuneet siivoojat.',
      'Näkymä erittelee muutospyynnöt kiireellisyyden perusteella.',
      'Vähintään vuorokautta ennen tullut pyyntö voidaan käsitellä rauhassa.',
      'Alle vuorokauden varoitusajalla tulleessa pyynnössä tarkistetaan, pystyykö jo määrätty siivooja tekemään muutoksen mukaisen käynnin.',
      'Jos pystyy → Ok, hän voi jatkaa',
      'Jos ei → Etsitään toinen siivooja',
    ],
  },
  {
    heading: 'Mitä siivoojien valinnassa katsotaan?',
    paragraphs: [
      'Valinnassa katsotaan, kuka on vapaa, kuka osaa tarvittavat tehtävät, onko kohteella erityisvaatimuksia (esim. turvallisuusselvitys, hygieniapassi jne.), onko kohde siivoojalle ennestään tuttu ja paljonko hänellä on vapaita työtunteja. Kotova tekee toistaiseksi kotisiivouksia, mutta tämä sovellus soveltuu erityisvaatimusten myötä myös kaupallisten ja hallinnollisten kohteiden vuorosuunnitteluun.',
    ],
  },
  {
    heading: 'Tärkeimmät valinnat',
    bullets: [
      'Ehdottomat ehdot ensin, pisteet sitten: siivooja, joka ei ole vapaa, ei osaa tehtäviä tai jolta puuttuu kohteen vaatima pätevyys, ei päädy suosituksiin. Sopivat järjestetään pisteiden mukaan, ja jokaisella on perustelu.',
      'Kotikohteessa oma vakiosiivooja on aina ensimmäisenä.',
      'Kun kukaan ei sovi, työnjohtaja voi ohittaa ehdon perustellen (esim. sovittu ylityö), ehdottaa asiakkaalle vapaita aikoja tai hylätä pyynnön perustellen. Näistä jää kirjaukset tapahtumiin.',
      'Päällekkäiset vuorot estetään tietokannassa, joten kaksi työnjohtajaa ei voi varata samaa siivoojaa samaan aikaan.',
    ],
  },
  {
    heading: 'Testaus',
    paragraphs: [
      'Siivoojien valintalogiikka on testattu yksikkötesteillä (Vitest) ja tietokannan oikeudet ja toiminnot omilla testeillään (pgTAP). Jokaisen muutoksen testit kirjoitettiin ja koodi tarkastettiin erillisessä vaiheessa, ei samassa kuin toteutus. Testien tehoa varmistettiin rikkomalla ydinlogiikkaa tarkoituksella ja tarkistamalla, että testit huomaavat sen. Lisäksi selaintesti (Playwright) kokeilee julkaistua demoa kirjautumisesta siivoojan valintaan asti, ja muutokset kokeiltiin käsin selaimessa ennen hyväksyntää.',
    ],
  },
  {
    heading: 'Jatkokehitys',
    paragraphs: [
      'Varalla olevien siivoojien kartoitus pyynnöillä siivoojille, keikan jatkaminen toisella siivoojalla kesken käynnin, veloituksen päivittyminen muutoksen mukaan ja asiakkaan tilaama lisäsiivous.',
    ],
  },
];

export const INTRO_FOOTER = 'Tämän tekstin saa auki uudelleen kohdasta "Tietoa projektista".';
