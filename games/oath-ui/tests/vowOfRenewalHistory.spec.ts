import { expect, test, type Page } from '@playwright/test'
import type * as TableFixture from '../src/lib/testing/tableFixture.js'

// Vow of Renewal: "Whenever any player burns [favor], you take the [favor] instead." Dana uses
// Dowsing Sticks (a secret placed on it, 2 favor burned); the History row says who took the favor.

async function openTable(page: Page, name: TableFixture.TableName) {
    await page.goto('/')
    await page.evaluate(async (name) => {
        const fixture = await import(
            new URL('/src/lib/testing/tableFixture.ts', location.href).href
        )
        return fixture.open(name)
    }, name)
}

const history = (page: Page) => page.locator('.history')
const USED = /^\s*you\s*used Dowsing Sticks, placing 1\s*on it and burning 2\s*: drew a relic/i

const SIZES = [
    { name: 'desktop', viewport: { width: 1280, height: 900 }, phone: false },
    { name: 'phone', viewport: { width: 375, height: 812 }, phone: true }
]

for (const { name, viewport, phone } of SIZES) {
    test.describe(`Vow of Renewal in the History (${name})`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        for (const [table, clause] of [
            ['vowOfRenewalOwn', /; took the 2 burned\s*back \(Vow of Renewal\);/],
            ['vowOfRenewalOther', /; Rhys\s*took the 2 burned\s*\(Vow of Renewal\);/]
        ] as const) {
            test(`${table}: the row that burned the favor says who took it`, async ({ page }) => {
                await openTable(page, table)
                await page.getByRole('tab', { name: 'History' }).click()
                const row = history(page).locator('p', { hasText: 'used Dowsing Sticks' })
                await expect(row).toHaveCount(1)
                await expect(row).toHaveText(USED)
                await expect(row).toHaveText(clause)
                // The row's favor tokens: the 2 burned, then the burned favor taken.
                await expect(row.locator('img[alt="favor"]')).toHaveCount(2)
                await page.mouse.move(2, 2)
                await page.screenshot({ path: test.info().outputPath(`${table}-${name}.png`) })
            })
        }
    })
}
