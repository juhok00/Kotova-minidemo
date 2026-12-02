# Site qualifications: research notes (plan 002)

The demo treats four site qualifications as a hard constraint, separate from skills. A site lists the
qualifications it requires (`sites.required_qualifications`); a cleaner lists the ones they hold
(`workers.qualifications`). These notes say why each one exists in the demo. KUVAUS.md (plan 007)
summarises them in Finnish.

**These are illustrative examples for a demo, not legal advice.** Each customer's own site rules and
the law in force at the time decide what is actually required.

| Value in the DB | Qualification | Legally required for a cleaner? | Demo site |
|---|---|---|---|
| `hygieniapassi` | Hygieniapassi (food hygiene certificate) | Usually not. Required of people who handle unpackaged, easily perishable food in food premises. A cleaner who does not handle food is usually outside this, but customers often require it for kitchen work. | Restaurant kitchens (customer requirement) |
| `turvallisuusselvitys` | Perusmuotoinen turvallisuusselvitys (basic security clearance) | Set by the site owner for sensitive premises. Can only be done with the person's prior written consent. | Government office |
| `tyoturvallisuuskortti` | Työturvallisuuskortti (occupational safety card) | Not statutory. Many clients' site rules require it from everyone working on the site, cleaners included. | Logistics warehouse |
| `rokotussuoja_48` | Vaccination protection under the Communicable Diseases Act, section 48 | Statutory for people who work in patient and client areas of social and health care units where at-risk patients are treated. | Care home |

## Hygieniapassi

- Ruokavirasto's rule: the certificate is required of a person who works in food premises and handles
  unpackaged, easily perishable food. Being in the kitchen is not enough on its own.
- So a cleaner who cleans a commercial kitchen without touching food is most likely not legally required
  to hold one. Restaurants commonly require it from kitchen cleaners anyway, so the demo labels it
  "asiakkaan vaatimus" (customer requirement).
- The certificate is valid indefinitely once granted.

Sources:
- [Ruokavirasto: handling of unpackaged, easily perishable food (guide, fi)](https://www.ruokavirasto.fi/globalassets/elintarvikkeet/elintarvikeala/hygieeninen-toiminta/ohje_pakkaamattoman_helposti_pilaantuvan_elintarvikkeen_kasittely_fi.pdf)
- [Ruokavirasto: hygieniapassi information for operators and inspectors](https://www.ruokavirasto.fi/globalassets/elintarvikkeet/hygieniapassi/hygieniapassi-tietoa-elintarvikealan-toimijoille-ja-valvojille.pdf)

## Turvallisuusselvitys (basic security clearance)

- The Security Clearance Act (726/2014) lets the party responsible for sensitive premises request a
  clearance for people who work there. Supo carries out the basic-level clearance.
- It can only be done with the person's prior consent, and the consent can cover a defined employment
  or task period.
- Correction to PROJECT-PLAN.md: its note "valid 5 years" could not be confirmed from the sources
  checked here, so the demo does not model validity at all (yes/no only). Its note that cleaners are an
  example role in a Turku city guideline was not re-checked in this plan either. KUVAUS should not
  repeat either claim without a source.

Sources:
- [Turvallisuusselvityslaki 726/2014 (Finlex)](https://www.finlex.fi/fi/laki/ajantasa/2014/20140726)
- [Government proposal HE 57/2013 on the Security Clearance Act](https://www.eduskunta.fi/valtiopaivaasiakirjat/HE+57/2013)

## Työturvallisuuskortti (occupational safety card)

- Not required by law. Holding one is voluntary, but many clients (construction sites, plants,
  warehouses) require it in their site rules from everyone who works there, subcontractors included.
- A card is valid for five years. Printed cards were discontinued in 2025, and validity is checked from
  Työturvallisuuskeskus's card search or the mobile card.
- The card does not replace the employer's legal duty to induct the worker.

Sources:
- [Työturvallisuuskeskus: occupational safety card search](https://tyoturvallisuuskortti.fi/en/occupational-safety-card-search/)
- [Työturvallisuuskeskus press release on ending printed cards (STT Info)](https://www.sttinfo.fi/tiedote/70807639/merkittava-muutos-tyopaikkojen-arkeen-tyoturvallisuuskeskus-luopuu-painetuista-tyoturvallisuuskorteista-1512025?lang=fi)

## Rokotussuoja (Communicable Diseases Act, section 48)

- Section 48 of the Communicable Diseases Act (1227/2016) requires that people who work in client and
  patient areas of social and health care units, where patients at medical risk are treated, have
  protection against measles and varicella (immunity or vaccination), and influenza vaccination.
  Staff caring for infants also need pertussis protection.
- Hospital and wellbeing-county guidelines apply it by task and premises, so a cleaner working in those
  areas falls under it, while one cleaning only office areas of the same building does not.
- **Why the demo stores only yes/no:** vaccination status is health data, a special category under
  GDPR article 9. The scheduling decision only needs to know whether the requirement is met, so the
  demo stores the single qualification `rokotussuoja_48` and never which vaccines a cleaner has had
  (data minimisation).

Sources:
- [Tartuntatautilaki 1227/2016 (Finlex)](https://www.finlex.fi/fi/laki/ajantasa/2016/20161227)
- [Tehy: the new Communicable Diseases Act and employee vaccinations (2017 slides)](https://tehy.fi/system/files/mfiles/luentomateriaali/2017/uusi_tartuntatautilaki_ja_asetus_-_tyontekijoiden_rokotukset_anni_virolainen-julkunen_19.9.2017_id_8482.pdf)
- [Xamk guide on vaccination protection (2023)](https://www.xamk.fi/app/uploads/sites/2/2024/06/XAMK-hyvinvointi_ohje-rokotussuojasta_paivitys-26102023-1.pdf)
