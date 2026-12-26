# Ändringslogg

## 0.1.1

- **Tillbaka** ligger överst på alla sidor utom startsidan och går till sidan du kom ifrån.
- **Pris:** en vara som saknar mängd räknas nu som saknad. Tidigare föll den bort tyst, och en delsumma kunde se ut som hela priset. Saknas underlag för de flesta varorna visas "Uppgift saknas". Kostnaden för hela förpackningar visas bredvid. Vatten räknas inte längre som en vara utan pris.
- **Näring:** varor utan mängd gör värdena ofullständiga på samma sätt.
- **Inköpslista:** du väljer vilka ingredienser som behöver köpas. Samma råvara hamnar på en rad även när recepten använder olika namn, kvalitet, skärning eller mått. Märken visas aldrig.
- **Handla:** "Har du det här?" påminner om återkommande varor och går att redigera. Sedan blir listan en checklista, och när allt är avbockat tömmer Klar listan.
- **Import:** en nyare fil för ett recept som redan finns väljs automatiskt som ersättare. Har du ändrat receptet själv får du välja.
- Recept utan bild har en genväg för att lägga till en.
- AI-instruktionen: uppskatta mängder när källan saknar dem, ge receptet ett namn som går att minnas och skriv aldrig ut märken.

Säkerhetskopior och recept från 0.1.0 fungerar som förut. Inköpslistor från 0.1.0 slås ihop enligt de nya reglerna.

## 0.1.0

Första versionen.

- Import av receptpaket (ZIP och JSON) med förhandsgranskning, dubblettkontroll och svenska felmeddelanden
- Bibliotek, sök med filter, råvarusökning, favoriter och samlingar
- Portionsskalning i ingredienser och steg
- Pris för 2, 4, 6, 8 och 10 portioner, och åtta näringsvärden, med källor och tydlig markering när något saknas
- Redigering med sparat original, egna foton och AI-förslag på bildplacering via fil
- Smart matlagning, steg för steg, flera timers och sessioner som överlever att appen stängs
- Inköpslista med sammanslagna mängder
- Säkerhetskopia och återställning
- Fungerar offline efter första besöket

### Medvetna avsteg och begränsningar

- Ingen synk mellan enheter och inga notiser i bakgrunden, enligt specifikationen.
- Bildbeskärning görs inte i appen. En notering om beskärning kan följa med i formatet.
- Egna funktioner för skalning (`custom`) stöds som tabell, inte som formel.
- Önskad serveringstid ger senaste starttid, men planen läggs inte baklänges.
- Priser kopplas inte till ICA automatiskt. De kommer från receptpaketet eller egen inmatning.
