/** Gemener, NFKC, bindestreck och skiljetecken blir mellanslag. Behåller å, ä, ö och japanska tecken. */
export const normalize = (s: string): string =>
  s
    .normalize('NFKC')
    .toLocaleLowerCase('sv')
    .replace(/[\u00ad\u200b]/g, '')
    .replace(/[-‐-―_/.,;:!?()"'’´`&+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Utan diakritiska tecken, så att "creme fraiche" hittar "crème fraîche". */
export const fold = (s: string): string => {
  const base = normalize(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return base.normalize('NFC')
}
