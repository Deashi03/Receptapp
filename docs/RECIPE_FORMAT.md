# Receptformat 1.0

Fälten beskrivs i [schemat](../schemas/recipe-package.schema.json) och förklaras för den som skapar paket i [AI-instruktionen](AI_IMPORT_INSTRUCTIONS.md). Här står det som appen gör med uppgifterna.

## Filtyper

| `format` | Fil | Används till |
| --- | --- | --- |
| `receptapp-package` | ZIP | Ett eller flera recept med bilder |
| *(inget)* | JSON | Ett recept utan bilder |
| `receptapp-data-update` | JSON | Nya priser, näringsvärden eller plan |
| `receptapp-image-analysis` | ZIP | Underlag från appen till en AI |
| `receptapp-image-annotations` | JSON | AI:ns bildförslag |
| `receptapp-backup` | ZIP | Säkerhetskopia av biblioteket |

En okänd `schemaVersion` avvisas med förklaring. Ett framtida 1.1 läggs till som en omvandling från 1.0 före valideringen, i `src/domain/recipe/validate.ts`.

## Gränser

| | Högst |
| --- | --- |
| ZIP-fil | 400 MB, 800 MB uppackad, 20 000 filer |
| JSON-fil | 5 MB |
| Bild | 25 MB, JPEG, PNG eller WebP |
| Packningsgrad för filer över 1 MB | 200:1 |

Allt kontrolleras innan något packas upp. Sökvägar med `..`, inledande `/`, enhetsbokstav eller bakstreck gör att hela paketet avvisas. Bildformat avgörs av innehållet, inte filnamnet. Okända filtyper ignoreras och redovisas.

Fel i ett recept stoppar bara det receptet. Recept och bilder skrivs i samma transaktion: allt eller inget.

## Skalning

Mängden räknas ut utan avrundning och avrundas först när den visas.

| Typ | Mängd för *n* portioner |
| --- | --- |
| `linear` | mängd × n / basportioner, båda gränserna i ett intervall |
| `fixed` | oförändrad |
| `custom` | värdet i tabellen, annars grundmängden med uppmaning att bedöma själv |
| `manual` | grundmängden med uppmaning att bedöma själv när n avviker |
| `toTaste` | ingen mängd, bara texten |

Visningen väljer enhet (150 ml blir 1,5 dl) och skriver "ca" när avrundningen är större än 3 %.

## Pris

För varje ingrediens med pris och jämförbar enhet:

1. **Inköp** = den billigaste kombinationen av hela förpackningar som täcker behovet, med 0,15 % tolerans. Utgångna erbjudanden räknas inte.
2. **Ingredienskostnad** = behov × (kombinationens pris / kombinationens innehåll).

Därför kan priset per portion skilja sig mellan 4 och 8 portioner. Exempel med ris, 500 g för 20 kr och 1 kg för 30 kr:

| Behov | Köp | Inköp | Ingredienskostnad |
| --- | --- | --- | --- |
| 400 g | 500 g | 20 kr | 400 × 20/500 = 16 kr |
| 800 g | 1 kg | 30 kr | 800 × 30/1000 = 24 kr |

Saknas pris eller mängd för någon vara visas en delsumma med "minst". Saknas det för fler varor än det finns för visas ingen summa alls. Valfria varor, varor "efter smak" och vatten ingår inte. I intervall används mitten för kostnad och övre gränsen i inköpslistan. Importerade scenarier (`priceScenarios`) används bara för exakt samma portionsantal, när råvarupriserna inte räcker.

## Näring

Mängd omräknad till underlagets enhet / basmängd × värde × `consumedShare`, summerat och delat med portioner. Varje ämne har egen status. Saknas ett ämne för en vara är summan "minst". Volym och vikt omvandlas bara med `density`, styck och vikt bara med `gramsPerPiece`.

Pris och protein med ofullständigt underlag hamnar sist vid sortering och följer inte med i filter med gräns.

## När ett recept redigeras

| Ändring | Följd |
| --- | --- |
| Mängd | Pris och näring räknas om. Importerade totalvärden blir inaktuella. |
| Namn eller specifikation på en råvara | Dess pris och näring markeras "behöver uppdateras" och räknas inte med, om du inte själv angett nya. |
| Ingrediens eller steg läggs till, tas bort, flyttas eller skrivs om | Den smarta planen pausas tills du godkänt den eller importerat en ny. |
| Borttagen ingrediens som nämns i ett steg | Namnet står kvar som vanlig text. |

**Återställ originalet** ersätter titel, beskrivning, ingredienser, steg, plan, pris, näring, taggar och bildplacering. Egna bilder, anteckningar, favorit och samlingar behålls. En egen huvudbild blir en vanlig bild om originalet hade en huvudbild.

## Dubbletter

Uppdatering erbjuds bara när receptets ID är detsamma. Samma innehåll, källänk eller namn ger en fråga, med "Behåll befintligt" som förval. Vid uppdatering behålls anteckningar, favorit, samlingar och egna bilder. Har du ändrat receptet kan du uppdatera enbart originalet.
