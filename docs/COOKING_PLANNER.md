# Matlagningsplaneraren

Koden ligger i `src/domain/planning`. Den är ren logik och testas utan webbläsare.

| Fil | Ansvar |
| --- | --- |
| `graph.ts` | Kontrollerar planen: cykler, saknade ID:n, resurser, tider |
| `schedule.ts` | Lägger ut momenten i tid |
| `session.ts` | En pågående matlagning och vad som händer när du trycker |
| `timers.ts` | Timers med absolut sluttid |

Går planen inte att använda importeras receptet ändå och lagas steg för steg.

## Så läggs planen

En girig, resursbegränsad planerare. Den ger en rimlig ordning, inte en bevisat optimal. Samma indata ger alltid samma plan. Vid varje tidpunkt startas det moment som:

1. har alla sina `dependencies` klara,
2. har lediga resurser,
3. inte kräver händerna om de är upptagna.

Bland flera möjliga avgör i tur och ordning: `priority`, moment som sköter sig själva före handmoment, obligatoriska före valfria, längst återstående kritisk väg, och sist ordningen i planen.

**Resurser** har ett antal. Två plattor betyder att två moment kan använda varsin. Ett pausat moment, eller ett vars timer gått ut men inte är kontrollerat, behåller sina resurser.

**Övervakade moment** (`monitor`) ligger parallellt, men handmoment under tiden får 30 sekunder extra per tillsyn.

**Känsliga moment** med `maxWaitSec`, eller `prep: timeCritical` (10 minuter), skjuts upp så att resultatet inte blir stående. Uppskjutningen bygger på när det övriga tidigast kan vara klart, så väntan kan bli längre om något drar ut på tiden.

## Tider

| Tid | Räknas ut |
| --- | --- |
| Total | När sista momentet är klart. Inte summan av alla tider. |
| Aktiv | Summan av handmomenten, inklusive tillsyn |
| Framförhållning | Skillnaden när `advance`-moment räknas bort |

Tiden för ett moment ändras med portionerna enligt `timeScaling`. Arbetstempot (snabb 0,8, normal 1, lugn 1,35) gäller bara aktiva, uppskattade moment med `prep`. Kok-, stek- och ugnstider ändras aldrig av tempot.

## Under matlagningen

Status som sparas: ej påbörjad, pågår, pausad, klar, överhoppad. Status som räknas ut: **väntar**, **kan börja** och **kontrollera**.

- En utgången timer betyder "kontrollera". Nästa moment låses upp först när du bekräftat att det är klart.
- Börjar du på ett nytt handmoment pausas det förra.
- "Jag behöver mer tid" ger momentet 5 minuter till. Kommande moment flyttas. Andra timers rörs inte.
- Planen räknas om från det verkliga läget varje gång något visas. Inget planerat klockslag sparas.
- Ångrar du ett moment ligger senare moment som redan är gjorda kvar.
- Hoppar du över ett obligatoriskt moment visas vad som bygger på det.
- Bockar du av ett steg i "Steg för steg" blir dess moment klara i den smarta planen, och tvärtom.

## Timers

En timer sparar sin sluttid. Nedräkningen räknas ur enhetens klocka varje gång. Stänger du appen i 23 minuter med en 20-minuterstimer visas +03:00 när du kommer tillbaka. Ändrar du enhetens klocka för hand blir tiden fel.

Ljud och vibration spelas bara för det som händer medan appen är öppen. Det som hände under frånvaron visas, men spelas inte upp i efterhand. Appen skickar inga notiser i bakgrunden.

## Senare

Önskad serveringstid räknar i 0.1 bara fram senaste start. Att samordna flera recept kan byggas genom att slå ihop deras planer till en graf med gemensamma resurser.
