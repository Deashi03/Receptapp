# Receptapp

En privat digital kokbok och matlagningsassistent för iPhone, iPad och dator. Version 0.1.1.

- Samla recept från kokböcker, foton, PDF:er och länkar. En AI gör om källan till ett receptpaket som appen läser.
- Allt visas på svenska, med mängder som följer valt antal portioner, även inne i stegen.
- Smart matlagning: appen föreslår vad du ska göra medan riset kokar, håller reda på flera timers och fortsätter där du var om appen stängts.
- Inköpslista, råvarusökning, samlingar, egna foton, uppskattat pris och näring med källor.
- Ingen server, inga konton, ingen statistik. Recepten sparas bara på din enhet och fungerar offline.

## Använda appen

När appen är publicerad på GitHub Pages finns den på **https://deashi03.github.io/Receptapp/**.

1. Öppna adressen i Safari på iPhone eller iPad.
2. Tryck på delningsknappen och välj **Lägg till på hemskärmen**. Öppna sedan alltid appen därifrån. Safari och hemskärmsappen kan ha varsin lagring.
3. Gå till **Importera** och hämta AI-paketet.
4. Ge AI-paketet till Claude eller en annan AI tillsammans med ditt recept. Be om ett receptpaket.
5. Importera filen du får tillbaka.

### Viktigt om dina data

Recepten finns bara i webbläsaren på den enhet där du importerade dem. De synkas inte. De försvinner om du rensar webbplatsdata eller tar bort appen från hemskärmen. Spara därför en säkerhetskopia under **Inställningar**, och använd samma fil för att flytta biblioteket till en annan enhet. Mer finns i [Integritet och lagring](docs/PRIVACY_AND_STORAGE.md).

## Utveckla

Kräver Node 22 eller senare.

```bash
npm ci
npm run dev          # utvecklingsserver
npm run build        # typkontroll och färdigt bygge i dist/
npm run preview      # visa bygget, med offlineläge
```

### Testa

```bash
npm run typecheck
npm run lint
npm test             # enhets- och integrationstester
npx playwright install chromium   # bara första gången
npm run e2e          # bygger och kör hela flöden i webbläsare
npm run validate-package -- fil.zip   # kontrollera ett receptpaket utan appen
```

Testplanen, resultaten och vad som behöver prövas på en riktig iPhone finns i [docs/TESTING.md](docs/TESTING.md).

### Struktur

| Mapp | Innehåll |
| --- | --- |
| `src/domain` | Ren logik utan webbläsare: skalning, pris, näring, sök, planering, timers |
| `src/storage` | IndexedDB, import, export, bildbearbetning |
| `src/features` | Vyerna |
| `src/app`, `src/components` | Navigering, session, gemensamma delar, service worker |
| `schemas`, `examples` | JSON-scheman och exempelpaket. Skapas av `npm run generate` |
| `docs` | Specifikation och dokumentation |

`src/domain/recipe/schema.ts` är enda källan till receptformatet. Ändras den: kör `npm run generate` och uppdatera AI-instruktionen.

## Publicera

Arbetsflödet `Publicera` bygger och lägger ut `main` på GitHub Pages. Det kräver att Pages är påslaget en gång: **Settings → Pages → Source: GitHub Actions**.

Integritet vid publicering:

- Det som läggs ut är appkoden, ikonerna, AI-paketet och två egna exempelrecept. Dina recept, bilder och kopior ingår aldrig.
- Sidan är öppen för alla som har adressen. Den som öppnar den får en egen, tom app.
- Lägg aldrig egna receptpaket eller säkerhetskopior i repot. `.gitignore` stoppar de vanligaste filnamnen, men repot är publikt.

## Dokumentation

- [AI-instruktion för import](docs/AI_IMPORT_INSTRUCTIONS.md)
- [Receptformat](docs/RECIPE_FORMAT.md)
- [Matlagningsplaneraren](docs/COOKING_PLANNER.md)
- [Integritet och lagring](docs/PRIVACY_AND_STORAGE.md)
- [Tester](docs/TESTING.md)
- [Ändringslogg](docs/CHANGELOG.md)
- [Produktspecifikation](docs/PRODUCT_SPEC.md)
