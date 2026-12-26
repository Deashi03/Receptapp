# Receptapp — bygginstruktion till Claude, version 0.1

**Dokumenttyp:** styrande produkt- och utvecklingsspecifikation  
**Version av produkten:** 0.1.0  
**Primär användare:** en privatperson som lagar mat från många olika källor.  
**Arbetsnamn:** Receptapp. Hårdkoda inte ett nytt varumärke innan användaren valt namn.

## 0. Uppdrag och arbetssätt

Du är ansvarig fullstackutvecklare, UX-designer och testare för denna första version. Bygg en verkligt fungerande app, inte en klickbar prototyp. Implementera koden i användarens GitHub-repo och dokumentera hur projektet startas, byggs, testas och senare utvecklas. Följ detta dokument som produktens primära kravspecifikation. Ändra inte dess funktionella mål för att göra utvecklingen enklare utan att dokumentera avsteget och dess konsekvens.

Om ett repo redan innehåller kod: inspektera filerna, befintliga instruktioner, tester och Git-status före ändringar. Respektera tidigare arbete. Om repo är tomt: etablera en enkel, hållbar struktur. Ta inga irreversibla beslut om publicering, datadelning, externa tjänster eller avgiftsbelagda API:er utan användarens godkännande.

Arbeta i verifierbara etapper. Börja med en kort genomförandeplan i repo, men stanna inte vid planering. Implementera, bygg, testa, åtgärda fel och redovisa resultat. Gör små sammanhängande commits om Git-miljön medger det. Versionshantera koden och dokumentationen, inte användarens privata receptbibliotek. Använd inga hårdkodade API-nycklar, inga hemligheter i frontend och inga osynliga externa dataöverföringar.

Kravord i dokumentet:
- **SKA:** obligatoriskt för 0.1.
- **BÖR:** stark rekommendation; implementera om det ryms utan att försämra kärnfunktionerna.
- **SENARE:** förbered en rimlig utökningsväg, men bygg inte nu och visa inga låtsasknappar.

En funktion är inte färdig för att den visas på skärmen. Den ska fungera med verklig data, även efter omladdning, ha rimliga felmeddelanden och vara testad.

---

## 1. Produktvision

Skapa en personlig, professionell digital kokbok och matlagningsassistent. Användaren ska kunna samla recept från helt olika källor: svenska och utländska kokböcker, PDF, fotografier, skärmdumpar, länkar, handskrivna anteckningar och AI-konversationer. En AI bearbetar respektive källa till ett förutsägbart, versionerat receptpaket som appen kan läsa.

Alla recept ska presenteras enhetligt och på svenska, även när originalet är japanskt, koreanskt, engelskt eller på ett annat språk. Originalnamn får bevaras som sekundär information. Bilder från källan placeras vid rätt recept eller tillagningsmoment. Användaren ska kunna lägga till egna bilder och förbättra recepten direkt i appen utan att skriva om originalkällan.

Fyra användningsområden:
1. Receptbibliotek: samla, indexera, hitta och filtrera.
2. Personlig kokbok: redigera, kommentera, fotografera och skapa egna samlingar.
3. Matlagningsassistent: förberedelser, intelligent arbetsordning, portionsanpassning, samtidiga timers och återupptagning.
4. Planering: råvarukostnad, näringsvärden och inköpslistor.

### Produktprinciper

- Inmatning/import ska kräva så lite handpåläggning som möjligt.
- Matlagning är inte alltid linjär. Assistenten ska stödja samtidiga arbetsprocesser, beroenden, realistiska förberedelser och omplanering.
- Appen ska gå att använda i köket på en iPhone och vara bekväm även på iPad.
- Ingen onödig administration. Användaren ska inte behöva logga att en måltid tillagats, hålla skafferiet uppdaterat eller hantera avancerade versionslistor.
- AI får inte hitta på receptinnehåll eller faktauppgifter. Osäkra värden ska markeras.
- Privat material ska förbli privat. Bibliotekets innehåll får inte hamna i ett publikt utvecklingsrepo eller en publik webbdistribution utan uttryckligt tillstånd.
- Allt som visas ska ge verklig nytta. Sträva efter en koncentrerad, lugn och konsekvent upplevelse.

### Avgränsning 0.1

Detta ska bli den första användbara versionen, inte slutprodukten. Följande ska fungera redan här: import/export, receptbibliotek, detaljer, metadata, sök/filter, favoriter, samlingar, redigering, bildhantering, portionsskalning, pris och näring från importdata, smart matlagningsläge, beständig session och timerhantering, samt enkel inköpslista och diskret sökning utifrån råvaror.

AI-bearbetningen av originalkällor och uppslagning av ICA-priser/näringsvärden sker i 0.1 i en separat Claude-/AI-session enligt en standardiserad instruktion som projektet levererar. Användaren får ett komplett importpaket och importerar det i appen. Appen utför sedan lokal validering, lagring, beräkning och planering. Ingen egen AI-server, betald modellintegration, automatisk ICA-skrapning eller inbyggt multimodalt API krävs för 0.1.

För egna foton ska appen stödja lokal uppladdning, manuell placering och ett AI-assisterat arbetsflöde via export/import av bildmetadata (se avsnitt 7). Visa inte att bilder har AI-analyserats om ingen analys har gjorts. Direkt AI-analys i appen är en framtida integration, inte en dold förutsättning för basfunktionerna.

**SENARE:** synk mellan enheter, automatisk AI-import direkt i appen, automatisk prisuppdatering, schemalagd veckoplanering, avancerad samordning av flera rätter, användarkonton, delning mellan användare. Förbered dataformatet för dessa utan att bygga halvfärdiga funktioner.

---

## 2. Arkitektur och leverans

Rekommenderad lösning för denna version: lokal-first responsiv Progressive Web App (PWA), med statisk frontend.

Föreslagen stack, om inget befintligt projekt motiverar annat:
- React + TypeScript + Vite.
- Strikt typkontroll, enhetliga UI-komponenter, små tydliga moduler.
- IndexedDB för recept, bilder/blobs, samlingar, inköpslistor, inställningar och sessionstillstånd. Använd ett etablerat lättviktigt bibliotek om det förenklar transaktioner/migreringar.
- Versionerade JSON-data och runtime-validering (t.ex. JSON Schema + validator eller Zod, med publicerbart format).
- Service worker och manifest för appens egna statiska resurser; använd lämplig cache- och uppdateringsstrategi. Offline först efter att appen faktiskt har laddats/cachats en gång.
- Stabil routing som fungerar vid omladdning och på GitHub Pages om den distributionsvägen väljs (t.ex. hash-routing och korrekt base-path).
- Enhetstester av beräkningar, datavalidering och planeringsmotor, integrationstester av lagring/import samt browser-/E2E-tester av användarflöden.

Använd en hållbar och enkel lösning framför överkomplexitet. Undvik en backend i 0.1 om den inte behövs. Separera affärslogik från UI: beräkningar och planering ska kunna testas utan webbläsaren.

Föreslagen struktur:
```text
src/
  app/
  components/
  features/
    library/
    recipes/
    collections/
    import-export/
    cooking/
    shopping/
    pantry-search/
    settings/
  domain/
    recipe/
    ingredients/
    pricing/
    nutrition/
    planning/
    timers/
  storage/
  styles/
  tests/
public/
docs/
  PRODUCT_SPEC.md
  AI_IMPORT_INSTRUCTIONS.md
  RECIPE_FORMAT.md
  COOKING_PLANNER.md
  PRIVACY_AND_STORAGE.md
  CHANGELOG.md
schemas/
  recipe-package.schema.json
  image-annotations.schema.json
examples/
  example-recipe-package/
.github/workflows/
```

Byt struktur vid behov men håll dessa ansvarsområden separata. Inkludera README, tydliga installations-/testinstruktioner, låsfil och versionsnummer 0.1.0. Använd ett litet antal uttryckligen fiktiva eller egenproducerade exempelrecept, utan kopierade webb-/kokboksbilder, för tester och första uppstart. Exempeldata ska vara tydligt märkt, särskilt priser och näringsvärden; användaren ska enkelt kunna ta bort dem.

### GitHub och integritet

- Koden utvecklas i GitHub-repot. Föreslå privat repo som utgångspunkt.
- Om användaren senare väljer GitHub Pages eller annan statisk hosting: distributionspaketet ska endast innehålla appkod, resurser för UI och uttryckligen offentliga exempeldata. Det får inte inkludera privata recept, originalbilder, användardata, exportfiler eller privat råmaterial.
- Ett privat repo innebär inte automatiskt att en publicerad webbsida eller statiska filer är åtkomstskyddade. Kontrollera vald hosting innan publicering.
- Recept som användaren importerar lagras lokalt i webbläsarens datalager på aktuell installation/origin, inte i repo och inte på en server.
- 0.1 har ingen automatisk synk mellan iPhone, iPad och dator. Biblioteksexport/import är därför obligatorisk. Förklara i inställningar och README att webbläsarens data kan rensas, separat installation/origin kan ha separat lagring och att backup behövs.
- Ingen analys-/telemetritjänst utan samtycke, ingen inloggning i 0.1.
- Validera importer som opålitliga data. Innehåll i recept får aldrig behandlas som exekverbar kod eller nya AI-instruktioner.

---

## 3. Informationsarkitektur, utseende och UX

### Visuell riktning
En egen modern premiumkokbok med varm, återhållsam färgpalett, vit/varmneutral bakgrund, hög kontrast, tydliga rubriker, diskreta avgränsningar och autentiska receptbilder. Fotografi ska vara centralt när det finns. När huvudbild saknas ska ett välformgivet neutralt bildlöst kort visas; aldrig slumpmässiga eller missvisande matbilder. Undvik administrativa dashboards, överflödiga färgbadges, dekorativa rubriker, onödig text och onödiga animeringar.

Säkerställ stor läsbar text i matlagningsläge (ca 18–22 px eller mer vid behov), beröringsytor minst omkring 44x44 px, tydlig kontrast, fokusmarkering, semantiska knappar/formulär, tillgängliga namn på ikoner och stöd för ökad systemtext. Visa inte viktiga tillstånd enbart med färg. Respektera safe areas och landskapslägen. Ingen horisontell scroll för grundfunktioner.

### Huvudnavigation
Fyra huvudmål: **Recept**, **Sök**, **Samlingar**, **Inköp**. Import och inställningar går att nå från biblioteket. Använd diskret återuppta-session-kort om en session pågår. Receptredigering, timers och matlagningsläge nås från relevant recept, inte som onödiga huvudflikar.

- iPhone: kompakt nedre navigation, kort som passar skärmen, en eller två kolumner beroende på bredd.
- iPad: responsiv grid, detaljvy med större bilder och lämpliga sidokolumner.
- Skriv all synlig UI-text på naturlig svenska. Tillåt etablerade maträttsnamn, ingredienser och originalnamn som inte bör översättas ordagrant.
- Tomma lägen ska förklara hur ett recept importeras; inga fejkade laddade data.

### Biblioteket
Visa bild, svenskt namn, total tid, relevanta nyckelord och vid behov pris/portion och favoritstatus. Undvik att visa alla taggar eller hela näringspanelen på varje kort. Tillåt sortering A–Ö, senast tillagda recept, tid, kostnad/portion och protein/portion. Hantera saknade värden sist och tydligt. Möjliggör grid/lista om det passar, men en bra responsiv layout räcker.

### Receptdetalj
Prioriterad visuell ordning:
1. Huvudbild (om sådan finns), rättens svenska namn, eventuellt originalnamn.
2. Tid, svårighetsgrad och korta relevanta kategorier.
3. Portionsväljare med 2, 4, 6, 8, 10; möjlighet till annan positiv heltalsmängd, t.ex. 1–30, inklusive originalportioner om annat.
4. Pris för vald sats och pris/portion, håll isär inköpskostnad när den finns.
5. Energi och protein/portion, expanderbar övrig näringsinformation.
6. Tydliga knappar för Börja laga, Favorit, Lägg till i inköp, Redigera, Lägg i samling.
7. Ingredienser, grupperade; checklista om lämpligt; visa skalerade mått.
8. Förberedelser och instruktioner i naturlig originalordning med relevanta bilder och tydlig mängd direkt i instruktion där exakt mängd finns.
9. Utrustning, egna anteckningar, källa, datadatum och osäkerheter i expanderbara sektioner.
10. Möjlighet att visa originalversionens strukturerade text och återställa den med bekräftelse.

Vid ändring av portionsantal uppdateras alla beroende värden tillsammans, inklusive ingredienser i instruktioner. Matlagningssessionen får en egen snapshot av recept och portioner för att externa ändringar inte ska förstöra pågående session.

---

## 4. Standardiserat receptformat och lagringsmodell

Bygg en dokumenterad och maskinvaliderbar specifikation. Fältnamnen får vara engelska i koden, men recepten och appens innehåll ska vara på svenska. Exemplen nedan är styrande på betydelsenivå; exakt JSON-schema, obligatoriska fält, enums, feltexter och validering ska fastställas i repo och stämma med implementationen. Skapa ett fullständigt testpaket enligt det faktiska schemat.

### Filformat

Använd ett versionerat ZIP-paket som primär transport för ett eller flera recept och deras bilder:
```text
receptpaket.zip
  manifest.json
  recipes/
    <recipe-id>.json
    <second-id>.json
  images/
    <recipe-id>/
      cover.webp
      step-01.webp
      ...
  README.txt                 # valfri importkommentar
```

Tillåt fristående JSON om inga bildfiler krävs. Manifestet innehåller formatidentitet, schemaVersion (t.ex. "1.0"), packageId, skapandedatum och en lista över receptfilernas sökvägar. Recept-ID ska vara stabilt (UUID eller annan unik identifierare), oberoende av namn. Använd stabila IDs även för ingredienser, grupper, steg, bilder och timerdefinitioner. Uppdatera eller migrera äldre format kontrollerat; ett okänt nytt format ska ge ett begripligt fel, inte förstöras.

Använd inte en enda stor JSON med bilder i base64 som standard för stora bibliotek. Spara lokala bilder som blobbar och referenser. Exporten ska vara portabel, med faktiska bildfiler inkluderade, inte bara interna blob-URL:er.

### Obligatoriska informationsområden per recept

- **Identitet:** id, schemaVersion, titleSv, originalTitle (valfritt), originalLanguage (valfritt), createdAt, updatedAt.
- **Källa:** typ, namn/titel, webbadress om känd, bok/sidnummer vid behov, datum för bearbetning, källnotering. Originalet behöver inte biläggas om det saknas eller inte bör kopieras. Bevara attribution.
- **Beskrivning:** kort informationsbärande introduktion om den finns eller är sakligt AI-sammanfattad.
- **Basportioner:** positiv mängd och eventuellt yield/utbyte om originalet anges på annat sätt.
- **Tid:** originalets uppgift (null om okänd), uppskattad aktiv tid, total tid, eventuell framförhållning (marinering etc.), osäkerhet och planeringsgrund.
- **Svårighetsgrad:** enkel/medel/avancerad/okänd, bedömd enligt dokumenterad regel.
- **Ingrediensgrupper:** t.ex. Marinad, Sås, Huvudrätt. Varje ingrediens har stabilt ID och standardiserat svenskt namn, kvantitet, enhet, skalningssätt, valfrihet, specifikation (t.ex. färsk/fryst), anmärkning samt relevanta normaliserade namn/alias. Bevara originalmått vid betydande konverteringsosäkerhet.
- **Instruktioner:** receptets sakliga svenska moment i begriplig ordning, stepId, titel, text eller strukturerade textsegment, ingrediensreferenser och bildreferenser. En råvarumängd som används delvis i ett steg ska uttryckas explicit om den finns i källan.
- **Matlagningsplan:** tasks med egna stabila ID:n, steg-/ingrediensreferenser, beroenden, typ, aktiv/passiv tidsuppskattning, resurser, tillsyn, villkor och färdighetskriterium enligt avsnitt 11.
- **Bilder:** imageId, relativ sökväg/blobreferens, roll (cover, ingredient, prep, step, result, other), tillhörande stepId om relevant, alt-text på svenska, källa (original/användare), eventuell beskärningsinformation och placeringssäkerhet.
- **Kategorier:** mattradition, huvudråvara, rättstyp, användning, tillagningsmetod, utrustning, egenskaper och relevanta fria sökord. Endast egenskaper som faktiskt kan beläggas.
- **Utrustning:** föreslagna resurser, inklusive flera exemplar vid verkligt behov.
- **Priser och näring:** strukturerade underlag samt uppskattningar, källor och datum enligt avsnitt 9–10.
- **Integritet/kvalitet:** importvarningar, saknade uppgifter, konverteringsosäkerhet, AI-uppskattade uppgifter och källdata som behöver användarens kontroll.

Saknade fakta representeras som null/okänt/uttryckligen saknat, inte 0 eller en påhittad siffra. Ett recept med ofullständig metadata ska kunna importeras så länge namn, en meningsfull ingredienslista och instruktionerna är användbara; kvalitetssignaler ska kunna granskas utan att störa normal matlagning.

### Portionsskalning och mått

Godkända enheter: g, kg, ml, l, dl, st, och svenska metriska köksmått tsk (5 ml), msk (15 ml), krm (1 ml). Använd g eller ml där det är mest användbart. Visa exempelvis 1,5 dl i stället för 150 ml om det är naturligare. Bevara "efter smak", "vid behov", intervall och icke-numeriska mått på ett strukturerat sätt. Omräkning volym → massa får bara ske med relevant känd densitet/produktdata; annars behåll metriskt volymmått. Använd inte ett generiskt antagande att 1 ml alltid är 1 g.

Skalningsregler per ingrediens:
- linear: basmängd × valda portioner/basportioner.
- fixed: mängden oförändrad (om receptet motiverar det).
- manual/toTaste: visa särskild instruktion och undvik falsk exakt skala.
- custom: dokumenterad funktion/tabell om underlag finns, annars manuell.
- ranges: skala båda gränserna om linjärt.
- count: behåll ett användbart bråk/del när råvaran kan delas; avrunda endast när det är meningsfullt och märk avrundning.

Exempel: olja till frityr, vatten till kokning eller salt efter smak ska inte alltid skalas linjärt. Skala ingrediensmängder matematiskt före formatavrundning. Undvik att två olika ställen visar motstridiga mängder för samma ingrediens. Fördela en ingrediens över steg via referenser med mängd/andel när källan är tydlig; vid kvalitativa instruktioner ska inte precision uppfinnas.

### Intern lagring

Skilj mellan transportformat och lokal databas. IndexedDB kan exempelvis innehålla stores för recipes, originalSnapshots, images, collections, favorites, shoppingLists, activeSessions och settings. Bevara referensintegritet vid import, ersättning, borttagning och återställning.

Ingen permanent tillagningshistorik. En aktiv session och dess tidsdata finns endast för att återuppta matlagningen. När session avslutas eller avbryts uttryckligen ska den rensas, med bekräftelse om användaren lämnar en aktiv session för en annan. Receptens import-/redigeringsdatum får sparas; det är inte tillagningshistorik.

---

## 5. AI-import: separat men integrerat arbetsflöde

Skapa en komplett **docs/AI_IMPORT_INSTRUCTIONS.md som en fristående instruktion för Claude eller annan AI**, baserad på detta dokument och det schema som faktiskt används. Den måste fungera utan att AI:n behöver läsa UI-koden. Bifoga/visa det aktuella JSON-schemat och ett giltigt exempel. Instruktionen är en primär leverabel, eftersom AI-importen är projektets grund.

Användaren i 0.1 ska kunna:
1. Ge AI:n en källa eller flera källor tillsammans med AI_IMPORT_INSTRUCTIONS.md och schema, exempelvis ett fotografi av en kokbokssida.
2. AI:n identifierar ett eller flera separata recept.
3. AI:n översätter, bevarar ingrediens-/instruktionsinnebörden, standardiserar, klassificerar, länkar bilder, söker pris- och näringsuppgifter när källor är åtkomliga, skapar realistisk matlagningsplan.
4. AI:n levererar ett valid JSON-/ZIP-paket, inklusive tillgängliga bildfiler, utan påhittade bilder eller uppgifter.
5. Användaren väljer fil i appen. Appen visar importförhandsgranskning och validering per recept, därefter importeras paketet.
6. Appen indexerar, visar receptet och beräknar dynamiska värden lokalt.

### Instruktionen i repo ska kräva av AI:n
- Läs hela källan, även bildtexter, tabeller, fotnoter och sidövergångar där relevant.
- Separera flera recept, blanda inte ingredienser eller bilder mellan dem.
- Översätt till grammatiskt naturlig svenska och bevara etablerade rätternas namn. Översätt även detaljer som tillagningsgrader, redskap, ingrediensspecifikationer och portionsangivelser.
- Återge användarens material troget. Skapa aldrig saknade delar som om de funnits i källan. AI-genererad plan, taggar, tidsuppskattning, pris och näring är härledda kompletteringar och ska märkas som sådana.
- Korrigera inte tyst misstänkt OCR-/måttfel. Flagga exempelvis oläsliga siffror, oklar temperatur, okänd portionsstorlek eller möjlig mismatch mellan ingredienser och steg.
- Klipp ut endast faktiska relevanta bilder ur material som är tillgängligt och får användas. Använd din faktiska möjlighet till bildbearbetning; om extraktion inte är möjlig, markera saknad bild och ge instruktion om manuell komplettering. Inga AI-genererade substitut om användaren inte uttryckligen ber om dem.
- Koppla huvudbilder till recept och stegbilder enligt verkligt bildinnehåll/caption. Osäker bildplacering ska vara "needsReview" och inte maskeras som säker.
- Använd tydliga, stabila filnamn och relativa sökvägar. Ingen filreferens får saknas.
- Använd endast tillgängliga och tillåtna pris-/näringskällor. Spara URL/källa, datum, underlag och relevant produkt/ställe; om internet eller uppgifter saknas, markera ofullständigt. Gissa inte.
- Ange inga exakta närings-/prisdata baserat enbart på allmän minneskunskap och kalla dem inte källverifierade.
- Skapa beroendeplanen utifrån receptet, inte bara den numrerade listan. Uppskatta arbetstider konservativt, markera uppskattningar, säkerställ att källans tider, temperaturer, färdighetskriterier och livsmedelssäkra moment bevaras.
- Validera paketet mot schemas innan leverans och sammanfatta viktiga brister, inte hela receptet i chatten om paketet redan innehåller det.

### Importhantering i appen

- Filväljare för JSON/ZIP, tydlig hjälptext och länk/knapp för nedladdning av aktuell instruktion/schema/exempel.
- Batchimport och preview: namn, antal recept och bilder, varningar, dubbletter, fel.
- Fel på obligatorisk struktur ska blockera berörd import med begriplig svensk förklaring. Tillåt att valda giltiga recept importeras från flerreceptspaket när övriga har isolerbara fel; skriv atomiskt per recept med bilder och referenser, och redovisa vad som faktiskt importerades.
- Identifiera dubblett via ID, källa, normaliserat namn och/eller innehållsfingerprint. Hård uppdatering baseras på stabilt ID, inte enbart namn. Visa "Behåll befintligt", "Importera som kopia", "Uppdatera" vid konflikt. Uppdatering får inte tyst skriva över egna anteckningar, bildplaceringar, favoriter, samlingar eller personliga ändringar.
- Säkra ZIP/JSON-gränser mot stora filer, path traversal, oväntade filtyper och dekomprimeringsbomber; ange rimliga maxgränser i README. Avvisa skadad data. Använd tillåtna filformat (JPEG/PNG/WebP; extra format endast om säkert stöd finns). Rendera importerad text som text, aldrig osanerad HTML.
- Vid export av hela biblioteket ska bilder, effektiva recept, originalversioner, samlingar, favoriter, anteckningar och relevanta inställningar följas med. Dokumentera exakt vad en backup innehåller; undanta aktiva sessionsdata om det inte säkert kan återställas på annan enhet. Import av backup ska ha förhandsgranskning och säkert beteende.

---

## 6. Personlig receptredigering och samlingar

Varje importerat recept får ett bevarat original (standardiserad originalversion från importpaketet) i bakgrunden och en redigerbar personlig version. Ingen avancerad versionshantering behövs.

Redigera direkt i appen:
- Titel, beskrivning, originalnamn, kategorier/taggar, tid, svårighetsgrad, utrustning.
- Ingrediensgrupper, namn, mängd, enhet, skalningsregel, valfri ingrediens, tillägg/borttagning/omordning.
- Instruktionssteg, ingrediensreferenser, bilder, timers, ordning, egna tips.
- Egna anteckningar som separat fält (t.ex. "Blev bättre med 20 g extra ingefära").
- Bildroller och bildordning.
- Vid behov korrigera pris-/näringsunderlag om användaren faktiskt har källdata; visa ursprung, datum och manuell markering.

Ge tydlig Spara/Avbryt, validera mått och referenser, varna innan navigering tappar osparat arbete. Visa bara meningsfulla fel. Bekräfta borttagning/återställning. Återställ receptets innehåll från original utan att i onödan förlora egna bilder, anteckningar, favoriter och samlingsmedlemskap; beskriv vilka delar återställningen påverkar.

När mängd eller råvara ändras:
- Räkna om pris/näring om ett tillräckligt fullständigt underlag finns.
- Markera tidigare snapshotvärden som inaktuella när underlag inte räcker. Visa hellre "Behöver uppdateras" än ett felaktigt belopp.
- Kvalitetssäkra planeringsreferenser. Borttagna ingredienser/steg får inte orsaka trasiga referenser. Markera matlagningsplanen som behöver granskas om ändringen är strukturell.
- Tillåt en trygg lokal reservplan i traditionell ordning tills användaren importerat en uppdaterad smart plan. Ge möjlighet till export av effektiva receptet för AI-korrigering.

Favorit: hjärt-/bokmärkesfunktion i kort och detalj. Behåll favoritstatus efter omladdning.

Samlingar: användaren skapar, döper om, tar bort och ordnar egna samlingar; samma recept får ingå i flera. Lägg till/ta bort recept enkelt. Borttagning av samling får inte ta bort recepten. Favoriter bör vara en särskild direkt åtkomlig vy, inte en manipulerad samling.

---

## 7. Egna bilder och AI-assisterad bildplacering

I receptdetalj/redigeraren ska användaren kunna ta ett foto via enhetens normala bildväljare/kamera där det fungerar, eller välja befintlig bild. Stöd lägg till/byt/ta bort, välj huvudbild, tilldela bild till ett eller flera relevanta steg (eller förberedelse), omordna och redigera alt-text/kommentar. Visa förhandsvisning, bevara orientering, optimera bildstorlek lokalt utan att orsaka orimlig kvalitetsförlust, och undvik onödig metadata som GPS-position när bilder kodas om. Lägg inte till bilder utan bekräftelse.

**0.1 – AI-assisterad bildtolkning utan egen AI-server:**
- Bygg en funktion i receptredigering för att exportera receptets kontext, relevanta nya valda bildfiler och stabila imageId/stepId till ett litet analysunderlag.
- Docs/AI_IMPORT_INSTRUCTIONS.md ska inkludera specifik instruktion för bildanalys: avgör om fotot föreställer färdig rätt, ingredienser, förberedelse, ett specifikt steg eller annat; föreslå role, linkedStepIds, svensk alt-text, förklaring och osäkerhet.
- Claude/AI returnerar en versionerad JSON-annotering som matchar receptets ID och de ursprungliga bild-ID:na. Appen importerar annotation, visar förslag per bild och användaren accepterar eller korrigerar. Validera att ID:n fortfarande finns. Ingen befintlig bildplacering ändras i tysthet.
- Manuell bildplacering ska alltid fungera offline och vara snabb. Om AI-tolkning inte är tillgänglig kan användaren helt hoppa över den.
- Förbered en liten analysadapter/interface så att framtida AI-integration kan leverera samma annotationsdata utan att ändra redigeraren eller bibliotekets format. Ingen API-nyckel i klienten.

---

## 8. Sökning, filtrering och råvarusökning

Bygg ett lokalt sökindex eller effektiv filtrering med minst följande:
- Svenskt namn, originalnamn och alternativa namn.
- Ingrediensnamn och relevanta synonymer (t.ex. "vitlök", "vitlöksklyfta" där relevant; "grädde" är inte automatiskt samma sak som alla gräddeprodukter).
- Taggar, mattradition, tillagningstyp, tidskategori, utrustning.
- Kombinerbara filter för huvudråvara, kök, typ av rätt, max uppskattad tid, svårighetsgrad, kostnad/portion, protein/portion, favorit och samling.
- Kostnads- och näringsfilter använder vald/referensportionsstorlek och redovisar vilken; sortera okända/ej uppdaterade värden sist och uteslut dem från exakta tröskelfilter om de inte kan verifieras.
- Fritext ska vara robust mot stora/små bokstäver, svensk normalisering, mellanslag, vanliga bindestreck och rimliga alternativa skrivsätt. Bevara korrekta svenska och japanska originalnamn.

Taggar ska vara semantiskt meningsfulla. "30 min" bör i första hand härledas från relevant realistisk tidsuppgift, inte ligga kvar som permanent missvisande tagg efter receptändring. Visa alltid om tid avser aktiv eller total tid.

**Diskret råvarusökning:** en sektion/knapp i Sök där användaren snabbt skriver några råvaror den har hemma. Ingen permanent obligatorisk skafferiinventering. Matcha recept på obligatoriska ingredienser och visa vilka valda råvaror som används, vilka viktiga ingredienser som saknas och en begriplig sortering. Anta inte att en ingrediens finns bara för att ett synonymförslag liknar den. Valfri enkel inställning för vanliga basvaror som användaren särskilt valt att räkna som tillgängliga; annars redovisa saknade basvaror. Ingen extra huvudflik.

---

## 9. Prisberäkning: källor, mängd och portionsscenario

Prisinformation ska komma från ICA.se där AI:n kan inhämta tillförlitliga och tillåtna uppgifter. Inmatningen görs i importfilen i 0.1, inte genom en klientbaserad skrapningsfunktion. ICA-priser kan vara butiksspecifika, förpackningsspecifika och ändras; det ska synas. AI:n ska välja en konsekvent referensbutik eller tydligt markera att butik saknas; fråga om det behövs. Hitta inte på butik eller aktuellt pris.

För varje prissatt ingrediens bevara:
- normaliserad råvaruidentitet, relevant produktnamn/produktvariant och förpackningsstorlek/kvantitet med enhet;
- förpackningspris, jämförpris om känt, SEK, prisdatum, butik/referens, käll-URL eller annan spårbar ICA-källa;
- eventuella alternativa relevanta förpackningar, källunderlag för erbjudanden och giltighet, om sådant faktiskt får användas;
- mängd som kan prissättas i en förenlig enhet, osäkerhet och status.

Två olika kostnadsbegrepp:
1. **Ingredienskostnad:** uppskattat värde av faktisk råvaruförbrukning, baserat på kostnad per använd enhet hos vald relevant förpackningskombination/produkt.
2. **Inköpskostnad:** summan av hela förpackningar som behöver köpas för att täcka behovet om allt saknas hemma.

I detaljvyn och portionsjämförelsen är **total ingredienskostnad för satsen** primär, med **pris per portion** sekundärt. Om inköpskostnad visas ska den märkas separat, aldrig blandas ihop för att förklara variationer.

Beräkna separata scenarier för exakt 2, 4, 6, 8 och 10 portioner, och jämför dem i en kompakt tabell/sektion. Räkna ut scenario på nytt när data medger det. Pris per portion får variera: olika förpackningspriser/jämförpriser, icke-linjär skalning eller dokumenterade kvantitetspriser kan ändra kostnaden. Anta inte att allt alltid är linjärt, billigare per portion eller att större portion automatiskt ger lägre pris. Om ändamålsenligt: välj förpackningskombinationer som täcker behovet på ett transparent sätt (exempelvis lägsta totala inköpskostnad bland tillgängliga alternativen), och beräkna förbrukningskostnad med ett konsekvent kostnadsunderlag.

Tillåt också AI-import av explicita scenarioestimat med underlag, om råvarupriser inte räcker för en lokal omräkning. Prioritera härledda färska lokala värden när kompletta data finns. Spara vad som beräknades, vilka antaganden som användes och källdatum. För andra valda portionsantal: beräkna om om möjligt; annars säg att separat prisuppskattning saknas (visa aldrig ett felaktigt scenario som exakt).

- Summera inte saknade prisposter som noll. Visa "Delvis beräknat" / "Prisuppgift saknas" och vilka viktiga ingredienser som saknas. Om det finns både underlag och kostnad för vissa ingredienser, visa tydligt att delbelopp är ett minimum/delsumma snarare än totalpris.
- Vid redigering: räkna om från relevanta råvarupriser om data räcker. Importerade totalsnapshots utan underlag blir gamla och måste märkas inaktuella. Prisdata uppdateras separat från innehåll via en uppdateringsimport som respekterar recept-ID, ingrediens-ID och aktuell version.
- Spara kronor med rimlig precision; beräkna med opåverkad numerisk precision eller ören där rimligt, och avrunda först vid presentation.
- Visa referensbutik, insamlingsdatum och "uppskattning", samt möjlighet att granska vilka källor som använts.
- Inga plats- eller butiksspecifika påståenden utan källunderlag. Om åtkomst till ICA saknas visas okänd kostnad. Fiktiva testdata märks som exempel och får inte blandas med verifierade priser.

---

## 10. Näringsvärden

AI:n ska vid import söka näringsvärden per standardiserad ingrediens, företrädesvis från en tillförlitlig livsmedelsdatabas (exempelvis Livsmedelsverkets databas) eller faktisk produktdeklaration. Bevara källan för varje råvara/underlag, om den avser rå eller tillagad form, basen (per 100 g, per 100 ml, per enhet etc.) samt källdatum.

Fält, när data finns:
- Energi i kcal (kJ kan sparas om underlaget finns).
- Protein i g.
- Kolhydrater i g.
- Fett i g.
- Fiber i g.
- Sockerarter i g.
- Mättat fett i g.
- Salt i g.

Energi och protein per portion har en tydlig, kompakt framträdande plats. Visa övriga näringsvärden i en expanderbar panel. Tillåt växling mellan per portion och hela satsen. Korrekt enhet och svensk talformatering. Värden uppskattas och kan påverkas av tillagning, spill, avrunnen marinad och ingrediensvariation.

Beräkning: skala manuell/linjär/annan mängd enligt samma portionsregler som receptet. Matcha rätt näringsbas och vikten/volymen för den form som värdet avser. Omvandling mellan g och ml kräver relevant underlag. Använd endast en konsekvent metod för rå/tillagad vikt och utbyte; dubblera inte vatten eller olja. Salt/natrium omvandlas endast om underlaget uttrycker vad som faktiskt avses (natrium × 2,5 för ungefärlig saltekvivalent, rätt enhet).

Summera bidrag, dividera med portioner, avrunda vid presentation. Märk partiella värden separat per näringsämne. Om tillräckliga data saknas, visa "Uppgift saknas" / "Delvis beräknat". 0 ska bara visas när faktisk nolluppgift finns. Tillåt tydligt källmärkta importerade näringsestimat om underlaget räcker för ett totalvärde men inte full lokal omräkning. Efter ingrediensändring gäller samma stale-regler som för pris. Uteslut inaktuella eller ofullständiga proteinvärden från exakt proteinfilter om de skulle skapa missvisande resultat.

---

## 11. Smart matlagningssystem — kärnfunktion

Detta är produktens mest särskiljande funktion. Bygg inte bara "nästa steg" ovanpå en traditionell receptlista. Modellerna och planeringen ska uttryckligen representera beroenden, arbete, samtidiga passiva processer, tillgång till utrustning och färdighetskriterier.

### 11.1 Tre presentationer
1. **Smart matlagning** (standard om en giltig plan finns): dynamisk arbetsplan, parallella moment och aktuella timers.
2. **Steg för steg**: ursprungsordning med checkliststatus, bilder, skalade ingredienser och timers, robust reservläge för recept utan komplett smart plan.
3. **Översikt**: vanlig detaljvy utan krav på aktiv guidning.

Användaren ska förstå vilket läge som används och enkelt byta. Behåll slutförda relevanta moment med stabila referenser när möjligt, och varna vid byte om viktig information annars skulle tappas.

### 11.2 Uppgiftsmodell

En task är ett tillagnings-/förberedelsemoment, inte nödvändigtvis samma sak som ett numrerat originalsteg. Ett originalsteg kan delas upp i aktiv start, passiv väntan och aktiv avslutning. Exempel: starta riset (aktiv) → koka ris (passiv) → kontrollera/avsluta (aktiv).

Task ska minst kunna uttrycka:
- taskId, svenskt kort namn, full instruktion, linkedStepIds, ingredientUsages.
- dependencies: task-ID:n som måste vara slutförda innan denna task är möjlig. Bör omedelbart kunna länka start- och avslutningsmoment via separata tasks; använd inga dolda ordningsantaganden.
- kind: active, passive, check/finish (eller motsvarande väl dokumenterat enum).
- estimatedDurationSec, eventuell durationRange och originaltid; aldrig tolka uppskattad tid som bevis för färdighet.
- Skalningsregel för arbetstid (fixed, portion-dependent, batch-dependent eller manuell/estimerad). Tillåt kapacitet/antal omgångar där känt. Förvärmning är normalt fixed; hackning växer ofta med råvarumängd. Om fakta saknas, använd tydligt markerad försiktig uppskattning/alternativ.
- requiredResources: exempelvis spisplatta, ugn med temperatur, kastrull, stekpanna; upptar resurs under relevant tid. Stöd åtminstone enkel exklusiv resurskontroll, dokumentera hur antal/multipla resurser stöds.
- attention: hands-on, monitor/intermittent (med påminnelser) eller unattended. Task som kräver uppmärksamhet får inte maskeras som helt passiv. En person kan normalt bara utföra ett aktivt handmoment åt gången.
- optional, prerequisites/instruction notes; obligatoriskt kontra flexibelt/tidskritiskt förberedelsemoment.
- readyCondition/finalCheck: t.ex. "köttet ska vara genomstekt", "löken mjuk", "ugn på rätt temperatur"; källans temperatur/tider där dessa faktiskt finns, inte påhittade.
- timerDefinitions: länkade och startbara varaktigheter/intervall, eventuella påminnelseintervall.
- priority/urgency; valfria begränsningar såsom tidigaste start, max säker/ kvalitetsmässig väntan, behöver serveras nära inpå, längre framförhållning (marinering över natt). Dessa ska inte tyst ignoreras om de är kritiska.

Validera ID:n, cykler, saknade beroenden, icke-negativa tider, ogiltiga resurskonflikter, referenser och motsägelser. Cyklisk/trasig plan får inte krascha biblioteket; markera planen otillgänglig och använd traditionellt läge. Imperativa instruktioner från import ska aldrig utlösa godtyckliga handlingar.

### 11.3 AI-planering vid import

AI:n producerar en genomtänkt beroendegraf, inte bara en ny ordning av originalstegen. Planen ska inkludera realistiska förberedelser: ta fram redskap/ingredienser där relevant, skölj/skala/hacka, blanda sås, förvärma ugn, koka upp vatten, starta apparater, marinering/vila. Lägg inte till främmande receptingredienser eller ändra den sakliga tillagningsmetoden.

Optimera för kvalitet, säkerhet och hanterbarhet, inte för maximal tidspress. Om tidskritisk wokning kräver att allt är förberett ska det blockeras tills obligatoriska preppmoment är klara. Vid gryta/ris kan flexibla förberedelser planeras under tillgänglig passiv tid. Samma panna kan inte användas parallellt av två tasks. Råvaror som behöver längre framförhållning ska synas tidigt. Undvik att planera känsliga färdiga komponenter alltför långt före servering.

Bevara originalreceptets tidsangivelse separat från appens beräknade tidsbudget. Ange om långt förarbete ingår/inte ingår och vad den aktiva respektive totala tiden betyder.

### 11.4 Lokal planeringsmotor

Implementera en deterministisk, testbar, resurshänsynstagande schemaläggare. En resursbegränsad topologisk greedy-listplanerare är tillräcklig för 0.1; påstå inte att resultatet är globalt optimalt.

Krav:
1. Bygg valid DAG och följ beroenden. Identifiera genomförbara, omedelbart möjliga tasks; en task med ej slutförda beroenden är blockerad.
2. Prioritera kritiska grenar, nödvändig förberedelse, pågående övervakning/färdighetskontroll och långa passiva moment som kan startas tidigt utan att försämra kvalitet.
3. Schemalägg normalt endast ett aktivt handmoment åt gången för en användare. Tillåt aktiva moment parallellt med verkligt passiva tasks endast när resurser och tillsyn tillåter det. För en task med tillsyn, reservera nödvändiga kontrollmoment och ge påminnelse.
4. Beräkna planerad start/slut och realistisk aktiv/total tid från portionsantal, arbetstempo, beroenden och resursbegränsningar. Total tid är inte summan av alla parallella durations.
5. Ange i UI varför nästa blockerade moment inte är redo (exempelvis "Såsen måste vara färdig").
6. Replanera efter verkligt användarbeteende: bevara completed tasks och deras verkliga status, pågående tasks, använda resurser och aktiva timers. Endast flytta kommande planerade starttider. Uppdatera återstående estimerad tid.
7. Tillåt "Jag behöver mer tid", "Markera som klart", "Hoppa över" endast där valfritt eller efter tydlig bekräftelse/konsekvens. Tillåt backa/korrigera status med rimlig hantering av beroenden.
8. En timer som gått ut betyder att momentet behöver kontrolleras, inte att beroendet är uppfyllt. Blockerade tasks blir redo först efter faktiska användarbekräftade färdighetskriterier.
9. Om en imported plan saknar resurs-/tidsdata, använd konservativ fallback och förklara osäkerheten. Bygg inte en generisk optimerare som flyttar irreversibla moment utan säkra beroenden.

Föreslagen task state: pending / blocked / ready (härledda där möjligt), running, needsCheck, completed, skipped, paused-manually. Bevara start-/sluttider och explicit user actions. Avsteg från plan är tillåtna och ska inte skapa onödiga varningar. Prioritera en robust arbetsordning framför att försöka pressa in maximal parallellitet.

Arbetstempo: inställning snabb/normal/lugn med dokumenterad faktor endast på uppskattade aktiva förberedelsemoment. Ändra inte källans tillagningstider, säkra temperaturer eller passiva timers. Låt användaren ändra en estimerad arbetstid manuellt.

**Valfritt för 0.1 efter kärnplaneraren:** ange önskad serveringstid och beräkna starttid baklänges från uppskattad arbetsplan, markera konflikt om man redan kommit för sent. SENARE: simultan samordning av flera separata recept.

### 11.5 Matlagningsläge – layout och interaktion

På liten skärm ska sektionen **Gör nu** vara dominerande: tydlig tasktitel, relevant bild när sådan finns, tydliga instruktioner, själva mängderna i texten, ev. färdighetskriterium, knapp för start/slutför och enkel åtkomst till nästa moment. Ingen utsmyckning eller irrelevant receptfakta medan man arbetar.

**Pågår parallellt:** kompakta kort med namn, tillagningsstatus, kvarvarande tid/övertid och nödvändiga påminnelser. Tillåt flera timers; de ska vara åtkomliga från alla relevanta vyer, inklusive när man går tillbaka till ingredienslistan. När timer löper ut visa "Kontrollera" och konkret färdighetskriterium. En person ska kunna se om exempelvis ris kokar när den hackar grönsaker.

**Förbered härnäst:** kort lista över färdiga/tillgängliga alternativa moment som går att utföra utan konflikt, samt nödvändiga kommande förberedelser. Visa vid behov varför en aktivitet väntar. Visa inte blockerade uppgifter som valbara utan förklaring.

**Mise en place:** sammanställ en checklista där förberedelser delas upp i obligatoriska före start, flexibla under tillagning och tidskritiska strax före användning. Systemet ska inte tvinga alla förberedelser före allt annat. Checkar synkas med planens task-ID:n för att undvika dubbelarbete.

Visa hel arbetsplan i expanderbar översikt/tidslinje, uppskattad återstående tid och status. Färga inte allt i olika färger. Ge tydlig knapp för avsluta/återuppta, och tillåt att användaren kan välja andra redo-tasks. Använd Screen Wake Lock när det finns och när användaren aktiverat det; hantera att API kan saknas eller släppas, inte en hård förutsättning.

### 11.6 Exempel på fungerande plan (måste finnas som test)

Fiktivt recept: ris + kyckling + sås, 4 portioner.
- A: mät ris/starta kastrull, aktiv 2 min.
- B: koka ris, passiv 23 min, beroende A, reservera kastrull/spisplatta.
- C: skär kyckling, aktiv uppskattat 5 min, oberoende B.
- D: hacka grönsaker, aktiv 5 min, oberoende B.
- E: blanda sås, aktiv 3 min.
- F: stek kyckling, aktiv uppskattat 10 min, beroende C/D/E (om receptet kräver dem före stekning), reservera annan spisplatta/stekpanna.
- G: låt såsen sjuda, passiv/övervakad 5 min, beroende F.
- H: kontrollera ris, aktiv kontroll, beroende B (B kan bli needsCheck innan användaren bekräftar).
- I: slutkontroll/servering, beroende G/H och relevanta färdighetskriterier.

Motorn ska föreslå A tidigt, kunna visa B som pågående samtidigt som C/D/E utförs, inte utföra två handmoment samtidigt, och inte göra I redo om ris/kyckling ännu inte är kontrollerade. Med bara en tillgänglig spisplatta ska F respektera B:s resurs. Om C tar längre tid ska F/G/I flyttas utan att B:s start/dueAt ändras.

---

## 12. Beständiga sessioner och verkliga timers

Påbörjad matlagning ska överleva:
- navigering till annan del av appen,
- växling till annan app och låst skärm,
- stängd flik/app och senare återöppning,
- omstart av telefon inom browserns normala beständiga lokala lagringsförmåga,
- att nätanslutningen försvinner efter initial cachelagring.

Spara sessionstillstånd omedelbart efter meningsfulla handlingar (start, slutför, ändra, paus, timerkontroll, välj task), transaktionellt i IndexedDB. Spara inte endast i React-state eller i en onbeforeunload-handler. Låt startsidan visa "Återuppta matlagning" med receptnamn och progress. Appen ska kunna visa en aktiv session utan att receptlistan först behöver laddas från nätet.

Sessionen omfattar sessionId, recipeId, recept-/plansnapshot, portioner, valda inställningar, tasks/states, tider, manuella avsteg, checklista, eventuella uppskattade planeringstider och timerdata. SchemaVersion för sessionen.

### Timerimplementation
- Använd absolut sluttid (dueAt i Unix-tid) samt starttid och vald duration, med state för running / paused-manually / elapsed / acknowledged. UI-nedräkning härleds från verklig klocka, inte från antal setInterval-ticks.
- Exempel: start 20:00 min, stäng appen, återvänd 23 minuter senare. Visa "Timern har löpt ut" och "+03:00", samt "Kontrollera" med relevant färdighetskriterium. Ett event om utgången timer får inte automatiskt markera task completed.
- Flera samtidiga timers och möjlighet att justera/förlänga/avsluta dem. En manuellt pausad timer sparar återstående tid; det är en avsiktlig funktion, inte automatisk paus vid appstängning.
- Vid focus/visibilitychange/återstart, läs om persistens och härled aktuella statustider på nytt. Dokumentera att tidsberäkning baseras på enhetens väggklocka (manuella tidsändringar kan påverka resultatet).
- Återkommande påminnelse för övervakning ska kunna visas medan appen är aktiv, utan att förväxlas med färdighetskontroll. Användarens val och webbläsarens faktiska stöd avgör ljud/vibration; garantera inte att ljud eller notiser fungerar på alla enheter.

**Medvetet avsteg:** Användaren har uttryckligen accepterat att påminnelser inte behöver fungera när appen ligger i bakgrunden eller är stängd. Bygg inga pushservrar eller bakgrundsnotiser som krav för 0.1. Ingen automatisk paus. När användaren återkommer ska statusen vara korrekt, inga upprepade gamla påminnelser spelas upp och appen ska inte behandla frånvaron som fel. Visa en lugn status för redan utgångna timers och omplanera återstående kommande tasks.

Ingen permanent tillagningshistorik, statistik över antal tillagningar eller krav på att logga avslut. Aktiv session rensas först vid uttryckligt avslut/avbryt, inte bara för att appen stängs.

---

## 13. Inköpslista

> **Ändrat i 0.1.1 av produktägaren.** Ingredienserna väljs i en dialog där alla är förvalda. Samma råvara blir alltid en rad, oavsett kvalitet, skärning eller mått. "Börja handla" visar först den redigerbara listan "Har du det här?" och gör sedan inköpslistan till en checklista. "Klar" tömmer listan när allt är avbockat. Märken visas aldrig.

Bygg en enkel men verkligt fungerande inköpslista. Från detaljvyn kan receptets valda antal portioner läggas till. Stöd flera olika recept samtidigt. Sortera per svensk butiksavdelning (frukt/grönt, mejeri, kött/fisk, torrvaror, frys, övrigt) och låt osäkra varor hamna i övrigt. Kryssa av och ändra mängd; allt sparas lokalt.

Slå samman säkert kompatibla råvaror i gemensamma metriska enheter, t.ex. 100 g + 200 g + 150 g gul lök = 450 g. Konvertera bara enheter när en rimlig omvandlingsgrund finns. Blanda inte färsk och torkad eller produkter med väsentligt olika specifikation om det inte är avsiktligt. Ha möjlighet att visa vilka recept en post härrör från, och ta bort en receptpost utan att förstöra andra mängder. Lägg till egna manuella poster. Inköpskostnad för hela förpackningar kan här visas separat om prissättningen räcker; delbelopp och källor tydliga.

Ingen omfattande veckokalender i 0.1.

---

## 14. Offline, prestanda, säkerhet och datakvalitet

- Recept, bilder, sök, redigering, portionsberäkning, matlagningsläge, timers, sessioner, favoriter, samlingar och inköpslistor ska fungera offline efter initial användning.
- Undvik att varje skärm läser hela bildbiblioteket; skapa thumbnail/lazy-load och hantera blob-URL-livscykel. Lagringen ska klara åtminstone hundratals recept, och datamodellen ska vara rimlig vid tusentals.
- Visa begripliga fel om lokalt lagringsutrymme inte räcker, en bild inte kan läsas eller en import avbrutits. Gör inga halvt genomförda uppdateringar som lämnar orphan-referenser.
- Inför versionshanterade DB-migreringar och test av version från närmast föregående schema där tillämpligt. Ingen automatisk rensning av användardata vid appuppdatering.
- Ha export/backup lätt åtkomlig från inställningar och förklara datalagring utan att kräva onboarding. Webbläsarens beständiga lagring kan bero på enhet och användarens inställningar; utlova inte absolut datagaranti vid rensning av webbdata eller avinstallation.
- Inga externa script/trackers som krävs för matlagning. Externa käll-länkar är valfria och behöver nätverk.
- Behandla Sök, taggar, namn, URL:er och importpayload som opålitlig input; undvik XSS, path traversal, obegränsad parsing/filstorlek, läckage av privat data. Öppna käll-länkar säkert.
- Bildinnehåll, recept från kokböcker och material från andra källor kan vara skyddat. Appen är ett privat bibliotek; lägg aldrig in sådant material som offentlig demo-/testdata utan tillstånd.
- Ingen automatiserad publicering eller upload av recept/egna bilder. Användaren har kontroll över export till AI och delning.

---

## 15. Implementeringsordning

Bygg i följande etapper. Efter varje etapp: kör relevanta tester, åtgärda fel och kontrollera att tidigare funktioner kvarstår.

**Etapp 1 – Projektgrund**
- Repo, TypeScript, build/test, UI-designsystem, responsiv navigation.
- Recipe schema, runtime-validation, lokal lagringsmodell, migrationsstrategi.
- Fiktivt, licensneutralt giltigt testpaket med komplett metadata, egna demoillustrationer eller inga bilder.
- Dokumenterad integritet/lagring och första backupformat.

**Etapp 2 – Receptbibliotek**
- Importpreview, validering, ZIP/JSON, dubbletter, bilder.
- Bibliotek/detaljvy, sök och kombinationsfilter, favoriter och samlingar.
- Full portionsskalning, strukturerade ingredienser/step references.
- Export/backup och återimport, testa integritet för bilder/metadata.

**Etapp 3 – Beräkningar och personalisering**
- Pris- och näringsmotorer med partiell data, separata scenarier 2/4/6/8/10.
- Receptredigering, originalversion, bildhantering, annotation import/export, käll- och statusvyer.
- Receptändringar ska uppdatera eller märka värden inaktuella.
- Enkel inköpslista, råvarusökning.

**Etapp 4 – Smart matlagning**
- Planvalidering, DAG och resursplanerare, realistisk aktiv/total tid, tempo.
- Smart UI, mise en place, parallella task cards, "Gör nu", "Pågår", "Förbered härnäst", traditionellt läge och översikt.
- Persistens för session, flera absoluta timers, återupptagning, offline, avsteg/omplanering.
- Bristfälliga planer ska falla tillbaka säkert, inte krascha.

**Etapp 5 – Slutlig dokumentation, kvalitet och release**
- Självständig AI_IMPORT_INSTRUCTIONS.md, aktuella scheman + giltiga exempel, README, testinstruktioner, changelog.
- Service worker/manifest, verifiera offlineflöde; kontrollera appens beteende på iPhone/iPad-liknande webbläsarstorlekar.
- Kör typkontroll, lint, samtliga tester, produktionsbuild och browser-flöden. Testa även felaktiga imports och verklig återhämtning efter stängning/omladdning.
- Redovisa vad som är verifierat och vad som behöver verklig enhetstestning. Publicera inte privat data.
- Märk release 0.1.0 först när exitkriterierna är uppfyllda eller dokumenterade undantag godkänts. Inga funktioner i gränssnittet som endast är placeholders.

---

## 16. Acceptanstester för 0.1

Skapa utöver enhetstester en reproducerbar testplan. Följande ska minst visas fungera:

### Import och bibliotek
- [ ] Importera ZIP med två recept och olika bilder; respektive bild hamnar vid rätt recept/step.
- [ ] Importera recept utan bild eller pris; läsbart och utan falska påståenden.
- [ ] Felaktigt schema/missing image/path traversal/okänd version ger tydlig information och lämnar befintligt bibliotek intakt.
- [ ] Dubblett identifieras; uppdatering behåller egna anteckningar/favoriter/samlingar eller kräver tydligt val.
- [ ] Exportera och återimportera ett bibliotek med original, egna bilder, ändrade recept, favoriter och samlingar.
- [ ] Sök på svensk titel, japanskt originalnamn, ingrediens och tagg; kombinera tids-/pris-/proteinfilter.

### Portioner, pris, näring
- [ ] Byt 2→4→6→8→10 portioner. Alla linjära mängder och strukturerade step-mängder följer med; fixed/toTaste-regler ändras korrekt.
- [ ] Same ingredient kan användas i flera steg utan dubbelräkning av total mängd.
- [ ] Pristest med två olika förpackningsstorlekar och icke-linjärt scenario ger olika total- och portionspriser enligt dokumenterad formel; ingredienser utan pris räknas inte som 0.
- [ ] Separata förbruknings- och inköpskostnader visas korrekt.
- [ ] Protein/energi/salt etc. beräknas på kompatibla enheter; saknad densitet/underlag ger okänt, aldrig fabricerad omvandling.
- [ ] Ändrad råvara ökar/minskar värde när tillräckligt underlag finns, annars tydlig inaktuellt-status.
- [ ] Närings- och priskällor, datum och referensbutik visas där kända.

### Redigering och bilder
- [ ] Ändra mängd, lägg till steg och skriv egen notering; omladdning bevarar ändring.
- [ ] Lägg till eget foto, gör det till huvudbild eller koppla till steg; omladdning/offline visar rätt bild.
- [ ] Exportera bildanalysunderlag och importera giltig AI-annotation; visa preview, acceptera eller korrigera. Saknat imageId ska inte orsaka tyst ändring.
- [ ] Återställ original enligt bekräftelse och behåll privat metadata enligt dokumenterad regel.
- [ ] Råvarusökning redovisar saknade ingredienser; inköpslista slår samman kompatibla poster och undviker inkompatibla.

### Smart matlagning
- [ ] Oberoende prep kan utföras under passiv ris-/ugnstillagning.
- [ ] Wok-liknande testplan blockerar tidskritiskt steg tills obligatoriska preppmoment är klara.
- [ ] Två aktiva handuppgifter körs inte parallellt av planeraren; exklusiv resurs används inte samtidigt.
- [ ] Cykel eller borttaget referens-ID ger svensk varning, fungerande traditionellt läge.
- [ ] Långsammare moment ändrar återstående tid men inte aktiva timer-deadlines.
- [ ] En färdig timer skapar needsCheck, inte completed; beroende uppgift väntar på kontroll.
- [ ] Portioner och arbetstempo ändrar uppskattningar enligt regler; passiva tillagningstider ändras inte för att användaren arbetar snabbare.
- [ ] Relevant information är synlig på liten mobilskärm utan horisontell scroll.

### Persistens och timer
- [ ] Starta två timers, stäng/omladda och simulera att klockan förflyttats; en visar kvarvarande tid och en visar övertid.
- [ ] Checklista, slutförda moment, portioner, pågående tasks och snapshot bevaras.
- [ ] Offline efter initial caching: öppna recept, byt portioner, navigera, återuppta matlagning och räkna om tid.
- [ ] Paus/förlängning av en timer påverkar inte andra timers.
- [ ] Appens frånvaroläge spelar inte upp gamla påminnelser efter återkomst, och ingen pushserver krävs.
- [ ] Avsluta/avbryt session, bekräfta vid behov; ingen permanent cook-history-post skapas.

Testa gärna med fejkad klocka i enhetstest och verklig browser-reload i integrationstest. Var tydlig med skillnaden mellan emulerad mobilbrowser och fysisk iPhone/iPad.

---

## 17. Slutleverans och avrapportering till användaren

När arbetet är klart, leverera:
1. Fungerande version 0.1.0 i repo.
2. Instruktion för lokal start och eventuell publicering, med integritetskonsekvenser.
3. **AI_IMPORT_INSTRUCTIONS.md**, schemafiler, giltigt exempelpaket och instruktion för egna bildannotationer. Användaren ska kunna ta dessa filer till Claude för att skapa fler kompatibla receptpaket.
4. Testresultat (faktiska kommandon, antal testfall och fel om sådana återstår), build-status och kort lista över relevanta manuella kontroller.
5. Kort genomgång av vad som ingår, vilka krav som eventuellt inte uppnåtts, kända begränsningar, beslut som fattats utan användarens uttryckliga vägledning.
6. Tydlig rekommenderad fortsättning mot 0.2, först efter att 0.1 är användbar.

**Slutkriterium:** Användaren ska kunna ta en riktig receptkälla, låta en AI skapa ett schemaenligt paket, importera det, hitta och redigera receptet, välja portioner, se källmärkta uppskattade priser och näringsvärden, lägga till egna bilder, laga maten med stöd av en begriplig arbetsplan och återuppta samma session när appen stängts. Det ska vara möjligt utan egen server eller kontinuerlig internetanslutning efter import och initial caching.

Bygg nu, följ etappordningen och leverera verkligt fungerande kärnfunktioner.
