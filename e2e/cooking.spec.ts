import { expect, test, type Page } from '@playwright/test'
import { CHICKEN, open, pick, sessionCount, SOUP, withExamples } from './helpers'

const NOON = new Date('2026-12-26T16:00:00Z')
const now = (page: Page) => page.getByRole('region', { name: 'Gör nu' })

async function startRice(page: Page) {
  await open(page, `/recept/${CHICKEN}`)
  await page.getByRole('link', { name: 'Börja laga' }).click()
  await page.getByRole('button', { name: 'Börja med smart matlagning' }).click()
  await expect(now(page).getByRole('heading')).toHaveText('Starta riset')
  await now(page).getByRole('button', { name: 'Börja', exact: true }).click()
  await now(page).getByRole('button', { name: 'Klart' }).click()
  await expect(now(page).getByRole('heading')).toHaveText('Riset kokar')
  await now(page).getByRole('button', { name: 'Starta timern' }).click()
  await expect(page.getByRole('group', { name: 'Riset kokar' })).toBeVisible()
}

test('riset kokar medan man skär, och överlever att appen stängs', async ({ page, context }) => {
  await context.clock.install({ time: NOON })
  await withExamples(page)
  await startRice(page)
  await now(page).getByRole('button', { name: 'Börja', exact: true }).click()
  await page.getByRole('button', { name: 'Ny timer' }).click()
  await page.getByLabel('Namn (valfritt)').fill('Brödet')
  await page.getByLabel('Minuter').fill('60')
  await page.getByRole('button', { name: 'Starta', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Brödet' })).toBeVisible()
  await expect(now(page).getByRole('button', { name: 'Klart' })).toBeVisible()
  const cutting = await now(page).getByRole('heading').textContent()

  await page.close()
  await context.clock.setSystemTime(new Date(NOON.getTime() + 20 * 60_000))
  const again = await context.newPage()
  await open(again, '/')
  await expect(again.getByText('Återuppta matlagning')).toBeVisible()
  await expect(again.getByLabel('Pågående matlagning')).toContainText('Kontrollera')
  await again.getByText('Återuppta matlagning').click()

  const check = again.getByRole('region', { name: 'Kontrollera Riset kokar' })
  await expect(check).toContainText('Allt vatten är uppsuget')
  await expect(check).toContainText(/\+0[23]:\d\d/)
  await expect(again.getByRole('group', { name: 'Brödet' }).getByRole('timer')).toContainText(/^(39|40):/)
  await expect(now(again).getByRole('heading')).toHaveText(cutting!)
  // Utgången timer är inte samma sak som klart moment.
  await expect(again.getByText('Väntar på att du kontrollerar: Riset kokar')).toBeVisible()
  await check.getByRole('button', { name: 'Ja, det är klart' }).click()
  await expect(again.getByRole('button', { name: 'Börja: Kontrollera riset' })).toBeVisible()
})

test('hela rätten går att laga klart, och inget sparas efteråt', async ({ page }) => {
  await withExamples(page)
  await startRice(page)
  for (let i = 0; i < 30; i++) {
    if (await page.getByRole('heading', { name: 'Allt är klart' }).isVisible()) break
    const act = now(page).getByRole('button', { name: /^(Klart|Börja|Starta timern)$/ })
    if (await act.first().isVisible()) await act.first().click()
    else await page.locator('.tcard').getByRole('button', { name: 'Klart', exact: true }).first().click()
    await page.waitForTimeout(60)
  }
  await page.getByRole('button', { name: 'Avsluta matlagningen' }).first().click()
  await expect(page.getByRole('link', { name: 'Börja laga' })).toBeVisible()
  await expect(page.getByText('Återuppta matlagning')).toHaveCount(0)
  expect(await sessionCount(page)).toBe(0)
})

test('avsteg: mer tid, ångra, byta vy och avbryta', async ({ page }) => {
  await withExamples(page)
  await startRice(page)
  await now(page).getByRole('button', { name: 'Börja', exact: true }).click()
  const before = await page.getByText(/Ungefär .* kvar/).textContent()
  await now(page).getByRole('button', { name: 'Jag behöver mer tid' }).click()
  await expect(page.getByText(/Ungefär .* kvar/)).not.toHaveText(before!)
  await expect(page.getByRole('group', { name: 'Riset kokar' }).getByRole('timer')).toHaveText(/^1[67]:/)
  await page.getByText(/^Förberedelser/).click()
  await page.getByRole('checkbox', { name: 'Blanda såsen' }).click()
  await expect(page.getByRole('checkbox', { name: 'Blanda såsen' })).toBeChecked()
  await page.getByRole('button', { name: 'Steg för steg' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: '3. Blanda såsen' }).getByRole('checkbox')).toBeChecked()
  await expect(page.getByRole('group', { name: 'Riset kokar' })).toBeVisible()
  await page.getByRole('button', { name: 'Ingredienser' }).click()
  await expect(page.getByRole('group', { name: 'Riset kokar' })).toBeVisible()
  await page.getByRole('button', { name: 'Avsluta matlagningen' }).click()
  await page.getByRole('button', { name: 'Fortsätt laga' }).click()
  await page.getByRole('button', { name: 'Avsluta matlagningen' }).click()
  await page.getByRole('button', { name: 'Avsluta', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Börja laga' })).toBeVisible()
  expect(await sessionCount(page)).toBe(0)
})

test('trasig plan ger varning och fungerande steg för steg', async ({ page }) => {
  await open(page, '/importera')
  const t = (id: string, dep: string) => ({ id, name: id, instruction: 'x', kind: 'active', attention: 'hands-on', durationSec: 60, stepIds: ['s'], dependencies: [dep] })
  await pick(page, 'Välj fil', 'r.json', JSON.stringify({ id: 'cykel', schemaVersion: '1.0', titleSv: 'Cykel', servings: { base: 2 }, ingredientGroups: [{ id: 'g', ingredients: [{ id: 'a', name: 'Ris', amount: 1, unit: 'dl' }] }], steps: [{ id: 's', text: 'Koka {{a}}.' }], plan: { tasks: [t('a1', 'b1'), t('b1', 'a1')] } }))
  await page.getByText('att känna till').click()
  await expect(page.getByText(/väntar på varandra i en cirkel/)).toBeVisible()
  await page.getByRole('button', { name: 'Importera 1 recept' }).click()
  await open(page, '/recept/cykel/starta')
  await expect(page.getByText(/Matlagningsplanen går inte att använda/)).toBeVisible()
  await page.getByRole('button', { name: 'Börja laga' }).click()
  await expect(page.getByText('Koka 1 dl ris.')).toBeVisible()
  await page.getByRole('button', { name: 'Klart' }).click()
  await page.getByRole('button', { name: 'Allt är klart, avsluta' }).click()
  await expect(page.getByRole('heading', { name: 'Cykel' })).toBeVisible()
})

test('allt fungerar offline efter första besöket', async ({ page, context }) => {
  const outside: string[] = []
  context.on('request', (r) => { if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) outside.push(r.url()) })
  await withExamples(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('link', { name: /Rostad tomatsoppa/ }).click()
  await expect(page.getByAltText(/tomatsoppa med krutonger/)).toBeVisible()
  await page.getByRole('group', { name: 'Vanliga portionsantal' }).getByRole('button', { name: '8' }).click()
  await expect(page.locator('.steps')).toContainText('2,4 kg tomat')
  await startRice(page)
  await page.reload()
  await expect(page.getByRole('group', { name: 'Riset kokar' })).toBeVisible()
  for (const p of ['/sok', '/samlingar', '/inkop', '/importera', '/installningar', `/recept/${SOUP}/redigera`, `/recept/${SOUP}/bilder`]) {
    await open(page, p)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(outside).toEqual([])
})

test('ingen vy kräver sidledsscroll @layout', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await withExamples(page)
  const fits = async (what: string) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const [w, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(w, what).toBeLessThanOrEqual(inner)
  }
  const views = ['/', '/sok', '/sok?lage=hemma', '/samlingar', '/inkop', '/importera', '/installningar', `/recept/${CHICKEN}`, `/recept/${CHICKEN}/redigera`, `/recept/${CHICKEN}/bilder`, `/recept/${CHICKEN}/starta`]
  for (const v of views) {
    await open(page, v)
    await fits(v)
  }
  await page.goto('about:blank')
  await startRice(page)
  await fits('matlagning')
  // Större systemtext.
  await page.addStyleTag({ content: ':root { font-size: 150% !important }' })
  await fits('matlagning, stor text')
  await page.getByRole('button', { name: 'Steg för steg' }).click()
  await fits('steg, stor text')
  expect(errors).toEqual([])
})
