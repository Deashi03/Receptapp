import { expect, type Page } from '@playwright/test'

export const CHICKEN = 'exempel-ingefarskyckling'
export const SOUP = 'exempel-tomatsoppa'

export async function withExamples(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Prova med två exempelrecept' }).click()
  // Recepten sparas ett i taget. Vänta tills hela importen är klar innan något laddas om.
  await expect(page.getByText('Exempelrecepten är tillagda.')).toBeVisible()
  await expect(page.locator('.card')).toHaveCount(2)
}
export const open = (page: Page, path: string) => page.goto(`./#${path}`)
/** Lägger hela receptet på inköpslistan. */
export async function addAll(page: Page) {
  await page.getByRole('button', { name: 'Lägg till i inköpslista' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Lägg till \d+ varor/ }).click()
  await expect(page.getByText(/ligger i inköpslistan/)).toBeVisible()
}
export const pick = (page: Page, label: string, name: string, content: string | Buffer, mimeType = 'application/json') =>
  page.getByLabel(label, { exact: true }).setInputFiles({ name, mimeType, buffer: Buffer.from(content) })

/** Riktig bildfil skapad i webbläsaren, med en känd färg. */
export async function photo(page: Page, color = '#2255cc'): Promise<Buffer> {
  const url = await page.evaluate((c) => {
    const el = document.createElement('canvas')
    el.width = 2400
    el.height = 1600
    const x = el.getContext('2d')!
    x.fillStyle = c
    x.fillRect(0, 0, 2400, 1600)
    return el.toDataURL('image/png')
  }, color)
  return Buffer.from(url.split(',')[1], 'base64')
}
export const sessionCount = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const o = indexedDB.open('receptapp')
        o.onerror = () => reject(o.error)
        o.onsuccess = () => {
          const q = o.result.transaction('sessions').objectStore('sessions').count()
          q.onsuccess = () => { o.result.close(); resolve(q.result) }
        }
      }),
  )
