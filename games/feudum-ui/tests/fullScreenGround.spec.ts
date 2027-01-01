import { expect, test } from './errorWatch.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Sizes = [
    { width: 375, height: 812, phone: true },
    { width: 812, height: 375, phone: true },
    { width: 768, height: 1024, phone: false },
    { width: 1024, height: 768, phone: false },
    { width: 1440, height: 900, phone: false }
] as const

for (const { width, height, phone } of Sizes) {
    test.describe(`full screen at ${width}x${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: phone, isMobile: phone })

        test('Contract, Board surface: nothing of the page behind shows through', async ({
            page
        }) => {
            await openFixture(page, 'hands-five-seats')
            const table = new ScenarioTable(page, phone)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await expect(page.locator('dialog:modal')).toHaveCount(1)
            await table.boardAtRest()
            await table.handAtRest()
            const shown = await page.screenshot({ animations: 'disabled' })
            // Whatever lets the page behind through shows it white now.
            await page.addStyleTag({ content: 'body { background: white !important }' })
            const changed = await page.screenshot({ animations: 'disabled' })
            expect(changed.equals(shown)).toBe(true)
        })
    })
}
