# Tester

```bash
npm run typecheck && npm run lint && npm test && npm run e2e
```

`tests/unit` prövar beräkningar och planering, `tests/integration` import och lagring mot en databas i minnet, och `e2e` hela flöden i Chromium mot det färdiga bygget under `/Receptapp/`.

## Acceptanskraven

| Krav | Testas i |
| --- | --- |
| ZIP med två recept, rätt bild på rätt plats | `import-export.test.ts`, `library.spec.ts` |
| Recept utan bild och pris | `import-export.test.ts`, `calculations.test.ts` |
| Fel schema, saknad bild, farlig sökväg, okänd version | `import-export.test.ts`, `library.spec.ts` |
| Dubbletter och skonsam uppdatering | `import-export.test.ts` |
| Säkerhetskopia fram och tillbaka | `import-export.test.ts`, `library.spec.ts` |
| Sök på titel, japanska, ingrediens, tagg och kombinerade filter | `search-shopping-edit.test.ts`, `library.spec.ts` |
| Portioner 2 till 10, fasta mängder, andelar i steg | `calculations.test.ts`, `library.spec.ts` |
| Olika förpackningar, delsummor, inköp mot förbrukning | `calculations.test.ts` |
| Näring, saknad densitet, delvärden | `calculations.test.ts` |
| Ändrad råvara blir inaktuell eller räknas om | `search-shopping-edit.test.ts` |
| Redigering, anteckning, återställning | `library.spec.ts`, `import-export.test.ts` |
| Eget foto, bildunderlag, AI-förslag | `library.spec.ts`, `search-shopping-edit.test.ts` |
| Råvarusökning och inköpslista | `search-shopping-edit.test.ts`, `library.spec.ts` |
| Tillbaka-knappen | `back.test.ts`, `library.spec.ts` |
| Ris, kyckling och sås (11.6), wok, en platta | `planning.test.ts` |
| Trasig plan ger varning och steg för steg | `planning.test.ts`, `cooking.spec.ts` |
| Utgången timer betyder kontroll, mer tid flyttar inte timers | `session.test.ts`, `cooking.spec.ts` |
| Stängd app, två timers, övertid | `session-and-schema.test.ts`, `cooking.spec.ts` |
| Offline | `cooking.spec.ts` |
| Ingen sidledsscroll, även med 150 % text | `cooking.spec.ts` |
| Avslutad session lämnar inget | `session-and-schema.test.ts`, `cooking.spec.ts` |

## Kontrollera på en riktig iPhone och iPad

Testerna emulerar skärmstorlek och pekskärm i Chromium. De prövar inte Safari. Gå igenom det här en gång på varje enhet:

- [ ] Lägg appen på hemskärmen och öppna den därifrån.
- [ ] Hämta AI-paketet och spara det i Filer.
- [ ] Importera ett receptpaket från Filer.
- [ ] Ta ett foto på högkant. Det ska visas åt rätt håll.
- [ ] Spara en säkerhetskopia och läs in den igen.
- [ ] Starta två timers, lås skärmen några minuter och öppna igen. Tiderna ska stämma.
- [ ] Hör du ljudet när en timer går ut med appen öppen? Tyst läge kan stänga av det.
- [ ] Tryck på lampan i matlagningsläget. Skärmen ska hållas tänd.
- [ ] Slå på flygplansläge, stäng appen helt och öppna den. Recept och bilder ska finnas kvar.
- [ ] Vrid till liggande. Inget ska hamna under kameraurtaget.
