import { normalize } from '../search/normalize'

/**
 * Avgör när två namn avser samma råvara på en inköpslista. Kvalitet ("fin", "av hög kvalitet"),
 * tillagning ("finhackad", "riven") och märke spelar ingen roll i butiken.
 * Torkat, fryst, rökt och liknande gör det, och hålls därför isär.
 */
export interface Identity {
  /** Grundnamn, t.ex. "gul lök". */
  base: string
  /** Det som gör varan till en annan vara, t.ex. "torkad". Tomt för vanlig vara. */
  state: string
}

const PREFIX = '(?:fin|grov|ny|tunn?|tunt|små|smått|lätt|färsk)?'
const PREP = new RegExp(
  `^${PREFIX}(?:hacka|rive|rivna|strimla|skiva|skure|skurna|tärna|krossa|pressa|mala|male|malna|klyfta|dela|skala|urkärna|skölj|sköljda|mosa|separera|uppvispa|vispa|avrunne|avrunna|rumstempererat?)(?:de|d|t|n|a|na)?$`,
)
const QUALITY = new Set(
  ('fin fina fint finare bra god gott goda bäst bästa hög höga kvalitet kvalité högkvalitativ högkvalitativt högkvalitativa premium prima äkta riktig riktigt riktiga extra ' +
    'eko ekologisk ekologiskt ekologiska krav svensk svenskt svenska färsk färskt färska stor stort stora liten litet små medelstor medelstort medelstora mogen moget mogna ' +
    'nykokt grovt tunt av från med i och eller gärna helst cirka ca').split(' '),
)
const STATES: [RegExp, string][] = [
  [/^(sol)?torka(d|t|de)$/, 'torkad'],
  [/^(djup)?frys(t|ta|en)$|^frus(en|et|na)$/, 'fryst'],
  [/^(varm|kall)?rök(t|ta)$/, 'rökt'],
  [/^(inlag(d|t|da)|picklad|picklade)$/, 'inlagd'],
  [/^konservera(d|t|de)$/, 'konserverad'],
  [/^laktosfri(tt|a)?$/, 'laktosfri'],
  [/^glutenfri(tt|a)?$/, 'glutenfri'],
  [/^vegansk(t|a)?$/, 'vegansk'],
  [/^osöta(d|t|de)$/, 'osötad'],
]
/** Kryddor där malen vara är något annat än den färska roten eller klyftan. */
const FRESH_OR_GROUND = new Set(['ingefära', 'vitlök', 'gul lök', 'koriander', 'gurkmeja', 'chili'])

const SAME = [
  ['vitlök', 'vitlöksklyfta', 'vitlöksklyftor'],
  ['gul lök', 'lök', 'gula lökar', 'lökar', 'gul lökar'],
  ['rödlök', 'röd lök', 'rödlökar', 'röda lökar'],
  ['salladslök', 'vårlök', 'salladslökar'],
  // Man köper hela ägg, även när receptet bara använder gulan eller vitan.
  ['ägg', 'hönsägg', 'äggula', 'äggulor', 'äggvita', 'äggvitor'],
  ['potatis', 'potatisar'],
  ['morot', 'morötter'],
  ['tomat', 'tomater'],
  ['citron', 'citroner'],
  ['lime', 'limefrukt', 'limefrukter'],
  ['gurka', 'gurkor', 'slanggurka'],
  ['soja', 'sojasås', 'japansk soja', 'kinesisk soja'],
  ['honung', 'flytande honung'],
  ['olivolja', 'jungfruolivolja', 'jungfru olivolja', 'extra jungfruolivolja'],
  ['vetemjöl', 'mjöl'],
  ['vetemjöl tipo 00', 'mjöl tipo 00', 'pastamjöl', 'tipo 00', 'tipo 00 mjöl'],
  ['majsstärkelse', 'maizena'],
  ['krossade tomater', 'tomatkross'],
  ['smör', 'osaltat smör', 'normalsaltat smör'],
  ['kikärtor', 'kikärter'],
  ['aubergine', 'äggplanta', 'auberginer'],
  ['zucchini', 'squash'],
  ['pecorino', 'pecorino romano'],
  ['parmesan', 'parmesanost', 'parmigiano reggiano'],
  ['nötfärs', 'färs av nöt'],
  ['matolja', 'neutral olja', 'neutral matolja', 'olja'],
  ['svartpeppar', 'peppar'],
  ['sesamfrön', 'sesamfrö', 'rostade sesamfrön'],
  ['srirachamajonnäs', 'srirachamajo'],
].map((g) => g.map(normalize))

const CANON = new Map(SAME.flatMap((g) => g.map((x) => [x, g[0]] as const)))

/** Märken som ibland följer med från en produktsida. De visas aldrig på listan. */
const BRANDS = new RegExp(
  `(^|\\s)(ica( (basic|selection|asia|i love eco))?|coop|xtra|garant|eldorado|willys|zeta|kockens|santa maria|arla( ko)?|felix|barilla|kikkoman|sempio|mutti|scan|kronfågel|risberg|risenta|kungsörnen|findus|knorr|heinz|abba|bregott|valio|philadelphia|de cecco|mae krua|änglamark)(?=\\s|,|$)`,
  'gi',
)

/** Namnet utan märke. Blir inget kvar behålls texten som den var. */
export function withoutBrand(name: string): string {
  const s = name.replace(BRANDS, ' ').replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '')
  if (!s) return name
  return /^\p{Lu}/u.test(name) ? s[0].toLocaleUpperCase('sv') + s.slice(1) : s
}

const stateOf = (words: string[]) => [...new Set(words.flatMap((w) => STATES.find(([r]) => r.test(w))?.[1] ?? []))]

export function identify(name: string, specification: string | null = null): Identity {
  const n = normalize(withoutBrand(name))
  const words = n.split(' ')
  const spec = normalize(specification ?? '').split(' ')
  const known = CANON.get(n)
  const kept = words.filter((w) => !QUALITY.has(w) && !PREP.test(w) && !stateOf([w]).length)
  const plain = kept.join(' ') || n
  const base = known ?? CANON.get(plain) ?? plain
  const state = stateOf([...words, ...spec])
  if (FRESH_OR_GROUND.has(base) && [...words, ...spec].some((w) => /^(mal(en|et|d|t|na)|pulver)$/.test(w))) state.push('malen')
  // Färsk pasta är en annan vara än torr. För övriga råvaror är "färsk" det vanliga.
  if (/pasta|spaghetti|tagliatelle|fettuccine/.test(base) && [...words, ...spec].some((w) => /^färska?$/.test(w))) state.push('färsk')
  return { base, state: state.sort().join(' ') }
}

/** Markörer som är bra att se i butiken, utan tillagningsord. "finriven, av hög kvalitet" blir "av hög kvalitet". */
export function shopNote(specification: string | null): string | null {
  const parts = (specification ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !normalize(p).split(' ').every((w) => PREP.test(w) || /^(och|i|små|stora|tunna|tunt|fint|grovt|bitar|skivor|strimlor|tärningar|klyftor|kuber)$/.test(w)))
  return parts.join(', ') || null
}

/** Kranvatten köps inte och påverkar varken pris eller näring. */
export const isWater = (name: string): boolean => /(^|\s)(kran)?vatten$/.test(normalize(name)) && !/kolsyra|mineral/.test(normalize(name))
