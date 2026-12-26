import { normalize } from './normalize'

/**
 * Säkra synonymer: olika ord för samma råvara. Närbesläktade men olika varor
 * (t.ex. vispgrädde och matlagningsgrädde) ska inte in här.
 */
const GROUPS = [
  ['vitlök', 'vitlöksklyfta', 'vitlöksklyftor'],
  ['lök', 'gul lök', 'gula lökar'],
  ['salladslök', 'vårlök'],
  ['ägg', 'hönsägg'],
  ['potatis', 'potatisar'],
  ['morot', 'morötter'],
  ['tomat', 'tomater'],
  ['koriander', 'färsk koriander'],
  ['soja', 'sojasås'],
  ['vetemjöl', 'mjöl'],
  ['majsstärkelse', 'maizena'],
  ['ris', 'jasminris', 'basmatiris', 'långkornigt ris'],
  ['krossade tomater', 'tomatkross'],
  ['mjölk', 'standardmjölk', 'mellanmjölk', 'lättmjölk'],
  ['smör', 'osaltat smör'],
  ['kikärtor', 'kikärter'],
  ['aubergine', 'äggplanta'],
  ['zucchini', 'squash'],
].map((g) => g.map(normalize))

export const synonymsOf = (term: string): string[] => {
  const n = normalize(term)
  return [...new Set([n, ...GROUPS.filter((g) => g.includes(n)).flat()])]
}
