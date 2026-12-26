# Ändringslogg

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
