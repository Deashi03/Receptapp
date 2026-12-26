/** Egenproducerade exempelrecept. Priser och näringsvärden är påhittade testdata. */
import type { RecipeInput } from '../src/domain/recipe/schema'

type GroupInput = RecipeInput['ingredientGroups'][number]
type IngInput = GroupInput['ingredients'][number]
type Opt = [amount: number, unit: 'g' | 'kg' | 'ml' | 'dl' | 'l' | 'st', priceSek: number]
type Nut = [kcal: number, protein: number, carbs: number, fat: number, fiber: number, sugars: number, satFat: number, salt: number]

const DATE = '2026-12-26'
const price = (productName: string, ...options: Opt[]): IngInput['price'] => ({
  productName: `${productName} (exempel)`,
  options: options.map(([amount, unit, priceSek]) => ({ amount, unit, priceSek })),
  store: 'Exempelbutiken (påhittad)',
  date: DATE,
  sourceNote: 'Påhittat pris för test. Inte från någon butik.',
  status: 'example',
})
const nutrition = (unit: 'g' | 'ml', v: Nut): IngInput['nutrition'] => ({
  basis: { amount: 100, unit },
  values: { energyKcal: v[0], proteinG: v[1], carbsG: v[2], fatG: v[3], fiberG: v[4], sugarsG: v[5], saturatedFatG: v[6], saltG: v[7] },
  form: 'raw',
  sourceName: 'Avrundade exempelvärden för test',
  date: DATE,
  status: 'example',
})

const quality = {
  warnings: ['Exempelrecept: priser och näringsvärden är påhittade.'],
  aiEstimated: ['Matlagningsplanen och arbetstiderna är uppskattade.'],
}
const source = { type: 'own' as const, name: 'Receptappens exempelrecept', processedAt: DATE, note: 'Skrivet för appen. Fritt att använda.' }

const rice: RecipeInput = {
  id: 'exempel-ingefarskyckling',
  schemaVersion: '1.0',
  titleSv: 'Ingefärskyckling med ris',
  originalTitle: '生姜チキンご飯',
  originalLanguage: 'ja',
  alternativeTitles: ['Shōga-chikin gohan'],
  createdAt: `${DATE}T12:00:00.000Z`,
  updatedAt: `${DATE}T12:00:00.000Z`,
  isExample: true,
  source,
  description: 'Stekt kyckling och knapriga grönsaker i en snabb ingefärssås. Riset sköter sig självt medan du skär resten.',
  servings: { base: 4 },
  time: { originalText: null, activeMin: 25, totalMin: 35, estimated: true, basis: 'Uppskattat från matlagningsplanen.' },
  difficulty: 'easy',
  ingredientGroups: [
    {
      id: 'ris',
      name: 'Ris',
      ingredients: [
        { id: 'jasminris', name: 'Jasminris', normalizedName: 'jasminris', aliases: ['ris'], amount: 4, unit: 'dl', density: 0.85, department: 'torrvaror', price: price('Jasminris', [500, 'g', 19.9], [1, 'kg', 32.9]), nutrition: nutrition('g', [350, 7, 78, 0.6, 1, 0.1, 0.2, 0]) },
        { id: 'vatten', name: 'Vatten', normalizedName: 'vatten', amount: 6, unit: 'dl', scaling: { type: 'custom', instruction: 'följ måttet på rispaketet', table: [{ servings: 2, amount: 3.5 }, { servings: 4, amount: 6 }, { servings: 6, amount: 8.5 }, { servings: 8, amount: 11 }, { servings: 10, amount: 13.5 }] }, essential: false, department: 'ovrigt', price: price('Kranvatten', [1, 'l', 0]), nutrition: nutrition('ml', [0, 0, 0, 0, 0, 0, 0, 0]) },
      ],
    },
    {
      id: 'sas',
      name: 'Sås',
      ingredients: [
        { id: 'soja', name: 'Japansk soja', normalizedName: 'sojasås', aliases: ['soja'], amount: 4, unit: 'msk', density: 1.15, department: 'torrvaror', price: price('Japansk soja', [150, 'ml', 24.9], [500, 'ml', 59.9]), nutrition: nutrition('ml', [70, 9, 7, 0, 0.5, 1, 0, 16]) },
        { id: 'honung', name: 'Flytande honung', normalizedName: 'honung', amount: 1, unit: 'msk', density: 1.4, department: 'torrvaror', price: price('Honung', [350, 'g', 45]), nutrition: nutrition('g', [320, 0.4, 80, 0, 0, 80, 0, 0]) },
        { id: 'ingefara', name: 'Ingefära', normalizedName: 'ingefära', specification: 'färsk, riven', amount: 20, unit: 'g', department: 'frukt-gront', price: price('Ingefära', [100, 'g', 7.9]), nutrition: nutrition('g', [80, 1.8, 16, 0.8, 2, 1.7, 0.2, 0]) },
      ],
    },
    {
      id: 'kyckling-gront',
      name: 'Kyckling och grönsaker',
      ingredients: [
        { id: 'kyckling', name: 'Kycklinglårfilé', normalizedName: 'kycklinglårfilé', aliases: ['kycklinglår'], amount: 600, unit: 'g', department: 'kott-fisk', price: price('Kycklinglårfilé', [700, 'g', 89.9], [1000, 'g', 109]), nutrition: nutrition('g', [160, 18, 0, 10, 0, 0, 3, 0.2]) },
        { id: 'morot', name: 'Morot', namePlural: 'Morötter', normalizedName: 'morot', aliases: ['morötter'], amount: 2, unit: 'st', gramsPerPiece: 80, department: 'frukt-gront', price: price('Morötter', [1, 'kg', 14.9]), nutrition: nutrition('g', [38, 0.6, 7.6, 0.2, 2.5, 5, 0, 0.1]) },
        { id: 'broccoli', name: 'Broccoli', normalizedName: 'broccoli', amount: 250, unit: 'g', department: 'frukt-gront', price: price('Broccoli', [250, 'g', 17.9]), nutrition: nutrition('g', [34, 3.5, 3.5, 0.4, 3, 1.7, 0.1, 0]) },
        { id: 'vitlok', name: 'Vitlöksklyfta', namePlural: 'Vitlöksklyftor', normalizedName: 'vitlök', amount: 2, unit: 'st', gramsPerPiece: 4, department: 'frukt-gront', price: price('Vitlök', [100, 'g', 9.9]), nutrition: nutrition('g', [140, 6, 28, 0.2, 2, 1, 0, 0]) },
        { id: 'olja', name: 'Rapsolja', normalizedName: 'rapsolja', amount: 2, unit: 'msk', scaling: { type: 'fixed' }, density: 0.92, essential: false, department: 'torrvaror', price: price('Rapsolja', [500, 'ml', 29.9]), nutrition: nutrition('g', [884, 0, 0, 100, 0, 0, 7, 0]) },
        { id: 'sesam', name: 'Sesamfrön', normalizedName: 'sesamfrö', scaling: { type: 'toTaste', instruction: 'efter smak' }, optional: true, essential: false, department: 'torrvaror' },
      ],
    },
  ],
  steps: [
    { id: 'steg-ris', title: 'Koka riset', text: 'Skölj {{jasminris}} i kallt vatten. Lägg i en kastrull med {{vatten}}, koka upp och sänk till låg värme. Sjud under lock i 12 minuter och låt sedan stå 5 minuter.', timers: [{ id: 'timer-ris', label: 'Riset sjuder', durationSec: 720, readyCondition: 'Allt vatten är uppsuget och riset är mjukt.' }] },
    { id: 'steg-skar', title: 'Förbered', text: 'Skär {{kyckling}} i bitar på 2–3 cm. Skiva {{morot}} tunt och dela {{broccoli}} i små buketter. Hacka {{vitlok}}.', tip: 'Byt skärbräda efter kycklingen.' },
    { id: 'steg-sas', title: 'Blanda såsen', text: 'Rör ihop {{soja}}, {{honung}} och {{ingefara}}.' },
    { id: 'steg-stek', title: 'Stek', text: 'Hetta upp {{olja:0.5}} i en stor stekpanna. Stek kycklingen gyllene på hög värme, cirka 6 minuter, och lägg upp den. Fräs morot, broccoli och vitlök i {{olja:0.5}} i 3 minuter.' },
    { id: 'steg-sjud', title: 'Sjud ihop', text: 'Lägg tillbaka kycklingen och häll i såsen. Låt sjuda i 4 minuter tills kycklingen är genomstekt och såsen blank.', timers: [{ id: 'timer-sjud', label: 'Såsen sjuder', durationSec: 240, readyCondition: 'Kycklingen är genomstekt och såsen är blank.' }] },
    { id: 'steg-servera', title: 'Servera', text: 'Fluffa riset med en gaffel. Lägg kyckling och grönsaker ovanpå och strö över {{sesam}}.' },
  ],
  plan: {
    basis: 'Uppskattad arbetsordning. Koktiden för ris och sjudtiden för såsen kommer från receptet.',
    resources: [
      { id: 'platta', name: 'Spisplatta', count: 2 },
      { id: 'kastrull', name: 'Kastrull', count: 1 },
      { id: 'panna', name: 'Stekpanna', count: 1 },
    ],
    tasks: [
      { id: 'ris-start', name: 'Starta riset', instruction: 'Skölj {{jasminris}}. Lägg i kastrullen med {{vatten}}, koka upp och sänk till låg värme.', stepIds: ['steg-ris'], kind: 'active', attention: 'hands-on', durationSec: 180, prep: 'before', resources: [{ resourceId: 'kastrull' }, { resourceId: 'platta' }], priority: 2 },
      { id: 'ris-kok', name: 'Riset kokar', instruction: 'Låt riset sjuda under lock i 12 minuter och sedan stå 5 minuter. Lyft inte på locket.', stepIds: ['steg-ris'], dependencies: ['ris-start'], kind: 'passive', attention: 'unattended', durationSec: 1020, durationEstimated: false, originalTimeText: '12 minuter + 5 minuter', resources: [{ resourceId: 'kastrull' }, { resourceId: 'platta' }], readyCondition: 'Allt vatten är uppsuget och riset är mjukt.', priority: 3 },
      { id: 'skar-gront', name: 'Skär grönsakerna', instruction: 'Skiva {{morot}} tunt och dela {{broccoli}} i små buketter. Hacka {{vitlok}}.', stepIds: ['steg-skar'], kind: 'active', attention: 'hands-on', durationSec: 300, timeScaling: 'portion', prep: 'flexible' },
      { id: 'skar-kyckling', name: 'Skär kycklingen', instruction: 'Skär {{kyckling}} i bitar på 2–3 cm.', stepIds: ['steg-skar'], kind: 'active', attention: 'hands-on', durationSec: 300, timeScaling: 'portion', prep: 'flexible' },
      { id: 'blanda-sas', name: 'Blanda såsen', instruction: 'Rör ihop {{soja}}, {{honung}} och {{ingefara}}.', stepIds: ['steg-sas'], kind: 'active', attention: 'hands-on', durationSec: 180, prep: 'flexible' },
      { id: 'stek', name: 'Stek kyckling och grönsaker', instruction: 'Hetta upp {{olja:0.5}}. Stek kycklingen gyllene på hög värme och lägg upp den. Fräs sedan grönsakerna i {{olja:0.5}}.', stepIds: ['steg-stek'], dependencies: ['skar-gront', 'skar-kyckling', 'blanda-sas'], kind: 'active', attention: 'hands-on', durationSec: 600, timeScaling: 'batch', batchServings: 4, resources: [{ resourceId: 'panna' }, { resourceId: 'platta' }], readyCondition: 'Kycklingen är gyllene och grönsakerna har lite tuggmotstånd.', priority: 1 },
      { id: 'sjud', name: 'Såsen sjuder', instruction: 'Lägg tillbaka kycklingen, häll i såsen och låt sjuda i 4 minuter. Rör om någon gång.', stepIds: ['steg-sjud'], dependencies: ['stek'], kind: 'passive', attention: 'monitor', monitorIntervalSec: 120, durationSec: 240, durationEstimated: false, originalTimeText: '4 minuter', resources: [{ resourceId: 'panna' }, { resourceId: 'platta' }], readyCondition: 'Kycklingen är genomstekt och såsen är blank.', priority: 3 },
      { id: 'ris-kontroll', name: 'Kontrollera riset', instruction: 'Smaka på riset och fluffa det med en gaffel.', stepIds: ['steg-ris', 'steg-servera'], dependencies: ['ris-kok'], kind: 'check', attention: 'hands-on', durationSec: 60, readyCondition: 'Riset är mjukt utan hård kärna.' },
      { id: 'servera', name: 'Servera', instruction: 'Lägg upp riset med kyckling och grönsaker. Strö över {{sesam}}.', stepIds: ['steg-servera'], dependencies: ['sjud', 'ris-kontroll'], kind: 'active', attention: 'hands-on', durationSec: 120 },
    ],
  },
  images: [
    { id: 'omslag', path: 'images/exempel-ingefarskyckling/cover.webp', role: 'cover', altSv: 'Illustration: en skål med ris, kyckling, broccoli och morot' },
    { id: 'bild-sas', path: 'images/exempel-ingefarskyckling/step-sas.webp', role: 'step', stepIds: ['steg-sas'], altSv: 'Illustration: sås i en liten skål med ingefära bredvid' },
  ],
  categories: { cuisine: ['Japanskt'], mainIngredient: ['Kyckling'], dishType: ['Huvudrätt'], usage: ['Vardag'], method: ['Stekning'], properties: [], keywords: ['ris', 'ingefära'] },
  equipment: [{ name: 'Kastrull med lock' }, { name: 'Stor stekpanna' }],
  quality,
}

const soup: RecipeInput = {
  id: 'exempel-tomatsoppa',
  schemaVersion: '1.0',
  titleSv: 'Rostad tomatsoppa med krutonger',
  createdAt: `${DATE}T12:00:00.000Z`,
  updatedAt: `${DATE}T12:00:00.000Z`,
  isExample: true,
  source,
  description: 'Tomater, lök och vitlök rostas mörka i ugnen och mixas till en fyllig soppa.',
  servings: { base: 4, yieldText: 'cirka 1,5 liter' },
  time: { activeMin: 20, totalMin: 60, estimated: true, basis: 'Uppskattat från matlagningsplanen.' },
  difficulty: 'easy',
  ingredientGroups: [
    {
      id: 'soppa',
      name: 'Soppa',
      ingredients: [
        { id: 'tomat', name: 'Tomat', normalizedName: 'tomat', aliases: ['tomater'], amount: 1.2, unit: 'kg', department: 'frukt-gront', price: price('Tomater', [500, 'g', 24.9], [1, 'kg', 39.9]), nutrition: nutrition('g', [20, 0.9, 3.5, 0.2, 1.3, 2.7, 0, 0]) },
        { id: 'gul-lok', name: 'Gul lök', namePlural: 'Gula lökar', normalizedName: 'gul lök', amount: 2, unit: 'st', gramsPerPiece: 110, department: 'frukt-gront', price: price('Gul lök', [1, 'kg', 12.9]), nutrition: nutrition('g', [40, 1.2, 8, 0.1, 1.8, 5, 0, 0]) },
        { id: 'vitlok', name: 'Vitlöksklyfta', namePlural: 'Vitlöksklyftor', normalizedName: 'vitlök', amount: 4, unit: 'st', gramsPerPiece: 4, department: 'frukt-gront', price: price('Vitlök', [100, 'g', 9.9]), nutrition: nutrition('g', [140, 6, 28, 0.2, 2, 1, 0, 0]) },
        { id: 'olivolja', name: 'Olivolja', normalizedName: 'olivolja', amount: 3, unit: 'msk', density: 0.92, department: 'torrvaror', price: price('Olivolja', [500, 'ml', 79.9]), nutrition: nutrition('g', [884, 0, 0, 100, 0, 0, 14, 0]) },
        { id: 'buljong', name: 'Grönsaksbuljong', normalizedName: 'grönsaksbuljong', specification: 'färdigblandad', amount: 5, unit: 'dl', department: 'torrvaror' },
        { id: 'salt', name: 'Salt', normalizedName: 'salt', scaling: { type: 'toTaste', instruction: 'efter smak' }, essential: false, department: 'torrvaror', nutrition: nutrition('g', [0, 0, 0, 0, 0, 0, 0, 100]) },
      ],
    },
    {
      id: 'krutonger',
      name: 'Krutonger',
      ingredients: [{ id: 'brod', name: 'Surdegsbröd', normalizedName: 'surdegsbröd', amount: 200, unit: 'g', department: 'ovrigt', price: price('Surdegsbröd', [500, 'g', 42]), nutrition: nutrition('g', [240, 8, 48, 1.2, 3, 2, 0.2, 1.2]) }],
    },
  ],
  steps: [
    { id: 'ugn', title: 'Värm ugnen', text: 'Sätt ugnen på 220 °C.' },
    { id: 'rosta', title: 'Rosta grönsakerna', text: 'Halvera {{tomat}} och klyfta {{gul-lok}}. Lägg på en plåt med {{vitlok}} och {{olivolja:0.67}}. Rosta i 35 minuter.', timers: [{ id: 'timer-rosta', label: 'Grönsakerna rostar', durationSec: 2100, readyCondition: 'Tomaterna är mjuka med mörka kanter.' }] },
    { id: 'krutong', title: 'Gör krutonger', text: 'Tärna {{brod}} och rosta gyllene i {{olivolja:0.33}} i en stekpanna.' },
    { id: 'mixa', title: 'Mixa soppan', text: 'Häll grönsakerna i en gryta med {{buljong}}. Mixa slätt och värm upp. Smaka av med {{salt}}.' },
    { id: 'servera', title: 'Servera', text: 'Servera soppan med krutongerna på toppen.' },
  ],
  plan: {
    basis: 'Uppskattad arbetsordning. Ugnstiden kommer från receptet.',
    resources: [
      { id: 'ugn', name: 'Ugn', count: 1 },
      { id: 'panna', name: 'Stekpanna', count: 1 },
      { id: 'gryta', name: 'Gryta', count: 1 },
      { id: 'platta', name: 'Spisplatta', count: 2 },
    ],
    tasks: [
      { id: 't-ugn', name: 'Ugnen värms', instruction: 'Sätt ugnen på 220 °C.', stepIds: ['ugn'], kind: 'passive', attention: 'unattended', durationSec: 900, resources: [{ resourceId: 'ugn', temperatureC: 220 }], readyCondition: 'Ugnen har nått 220 °C.', priority: 3 },
      { id: 't-skar', name: 'Skär tomater och lök', instruction: 'Halvera {{tomat}} och klyfta {{gul-lok}}. Lägg på plåten med {{vitlok}} och {{olivolja:0.67}}.', stepIds: ['rosta'], kind: 'active', attention: 'hands-on', durationSec: 480, timeScaling: 'portion', prep: 'before' },
      { id: 't-rosta', name: 'Grönsakerna rostar', instruction: 'Ställ in plåten mitt i ugnen och rosta i 35 minuter.', stepIds: ['rosta'], dependencies: ['t-ugn', 't-skar'], kind: 'passive', attention: 'unattended', durationSec: 2100, durationEstimated: false, originalTimeText: '35 minuter', resources: [{ resourceId: 'ugn', temperatureC: 220 }], readyCondition: 'Tomaterna är mjuka med mörka kanter.', priority: 3 },
      { id: 't-tarna', name: 'Tärna brödet', instruction: 'Tärna {{brod}}.', stepIds: ['krutong'], kind: 'active', attention: 'hands-on', durationSec: 180, timeScaling: 'portion', prep: 'flexible' },
      { id: 't-krutong', name: 'Rosta krutonger', instruction: 'Rosta brödet gyllene i {{olivolja:0.33}}. Rör ofta.', stepIds: ['krutong'], dependencies: ['t-tarna'], kind: 'active', attention: 'hands-on', durationSec: 360, prep: 'timeCritical', maxWaitSec: 900, resources: [{ resourceId: 'panna' }, { resourceId: 'platta' }], readyCondition: 'Brödet är gyllene och krispigt.' },
      { id: 't-mixa', name: 'Mixa och värm soppan', instruction: 'Häll grönsakerna i grytan med {{buljong}}. Mixa slätt, värm upp och smaka av med {{salt}}.', stepIds: ['mixa'], dependencies: ['t-rosta'], kind: 'active', attention: 'hands-on', durationSec: 420, resources: [{ resourceId: 'gryta' }, { resourceId: 'platta' }], readyCondition: 'Soppan är slät och rykande het.' },
      { id: 't-servera', name: 'Servera', instruction: 'Häll upp soppan och toppa med krutongerna.', stepIds: ['servera'], dependencies: ['t-mixa', 't-krutong'], kind: 'active', attention: 'hands-on', durationSec: 60 },
    ],
  },
  images: [
    { id: 'omslag', path: 'images/exempel-tomatsoppa/cover.webp', role: 'cover', altSv: 'Illustration: tomatsoppa med krutonger i en djup tallrik' },
    { id: 'bild-platt', path: 'images/exempel-tomatsoppa/step-rosta.webp', role: 'step', stepIds: ['rosta'], altSv: 'Illustration: halverade tomater och lök på en ugnsplåt' },
  ],
  categories: { cuisine: ['Europeiskt'], mainIngredient: ['Tomat'], dishType: ['Soppa'], usage: ['Vardag'], method: ['Ugn'], properties: ['Vegetariskt'], keywords: ['krutonger'] },
  equipment: [{ name: 'Ugnsplåt' }, { name: 'Gryta' }, { name: 'Stekpanna' }, { name: 'Stavmixer' }],
  quality: { ...quality, missing: ['Pris och näring för grönsaksbuljongen saknas med avsikt, för att visa ofullständiga uppgifter.'] },
}

export const examples: RecipeInput[] = [rice, soup]

/** Minsta möjliga giltiga recept: ingen bild, inget pris, ingen näring, ingen plan. */
export const minimal: RecipeInput = {
  id: 'exempel-havregrynsgrot',
  schemaVersion: '1.0',
  titleSv: 'Havregrynsgröt',
  isExample: true,
  servings: { base: 1 },
  ingredientGroups: [
    {
      id: 'grot',
      ingredients: [
        { id: 'havregryn', name: 'Havregryn', amount: 1, unit: 'dl', department: 'torrvaror' },
        { id: 'vatten', name: 'Vatten', amount: 2, unit: 'dl', essential: false },
        { id: 'salt', name: 'Salt', scaling: { type: 'toTaste', instruction: 'en nypa' }, essential: false, department: 'torrvaror' },
      ],
    },
  ],
  steps: [{ id: 'koka', text: 'Blanda {{havregryn}}, {{vatten}} och {{salt}} i en kastrull. Koka upp och låt sjuda några minuter under omrörning.' }],
}
