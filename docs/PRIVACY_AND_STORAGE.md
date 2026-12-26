# Integritet och lagring

## Var finns dina recept?

I webbläsarens databas (IndexedDB) på enheten. Ingenting skickas till någon server. Appen har inga konton, ingen statistik och inga externa skript. En säkerhetsregel i sidan (CSP) hindrar den från att kontakta andra adresser. Länkar till receptkällor öppnas bara när du trycker på dem.

| Lagras | Innehåll |
| --- | --- |
| `recipes` | Din version av varje recept, anteckningar, favorit |
| `originals` | Receptet som det importerades |
| `images` | Bilddata och miniatyrer |
| `collections` | Samlingar |
| `shopping` | Inköpslistan |
| `sessions` | Högst en pågående matlagning. Raderas när du avslutar. |
| `settings` | Inställningar |

Ingen historik över vad du lagat sparas.

## När kan data försvinna?

- Du rensar historik och webbplatsdata.
- Du tar bort appen från hemskärmen.
- Webbläsaren rensar när enheten har ont om plats, eller efter lång tid utan användning. "Skydda lagringen" i Inställningar ber webbläsaren att låta bli. Den kan säga nej.
- Du byter adress. Varje adress och webbläsare har egen lagring, och på iPhone kan Safari och hemskärmsappen ha varsin.

En ny version av appen rensar aldrig recept. Databasen har versionsnummer och ändras bara med migreringar.

## Säkerhetskopia

Ingår: alla recept med dina ändringar, originalen, alla bilder, anteckningar, favoriter, samlingar, inköpslistan och inställningarna.

Ingår inte: pågående matlagning och timers, samt priserna på inköpslistans rader. Priserna i recepten ingår.

Kopian är en vanlig ZIP utan lösenord. Den som får filen kan läsa allt i den.

Vid återställning visas innehållet först. Recept du redan har behålls om du inte väljer något annat. Samlingar slås ihop.

## Det du själv delar

Ger du ett foto, ett receptpaket eller ett bildunderlag till en AI gäller den tjänstens villkor. Appen exporterar bara det du väljer. Egna foton kodas om i enheten, högst 1 800 px, och då försvinner GPS-position och annan metadata. Bilder som kom med ett importerat paket ändras inte.

## Publicering

Repot och en publicerad GitHub Pages-sida är öppna för alla. Där finns appkoden och två egna exempelrecept, aldrig dina recept. Material ur kokböcker kan vara skyddat av upphovsrätt. Håll det i appen och lägg det inte i repot.
