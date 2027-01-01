import type { Page } from '@playwright/test'
import type { SeatPlacesTable } from '../src/lib/testing/seatPlacesPage.js'
import { expect, test } from './errorWatch.js'

declare global {
    interface Window {
        seatPlaces: SeatPlacesTable
    }
}

async function openTable(page: Page) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import { seatPlacesTable } from '/src/lib/testing/seatPlacesPage.ts'
            window.seatPlaces = seatPlacesTable()
            document.body.dataset.seatPlaces = ''`
    })
    await page.waitForSelector('body[data-seat-places]', { state: 'attached', timeout: 45_000 })
}

test('a panel that comes, or turns to the seat, between two frames is found at once', async ({
    page
}) => {
    await openTable(page)
    const sides = await page.evaluate(() => {
        const { side, addPanel, forget } = window.seatPlaces
        const none = side()
        const added = addPanel()
        const come = side()
        added.remove()
        const gone = side()
        const other = addPanel('p1')
        const anothers = side()
        other.setAttribute('data-seat-panel', 'p2')
        const turned = side()
        other.remove()
        forget()
        const forgotten = side()
        addPanel()
        return { none, come, gone, anothers, turned, forgotten, again: side() }
    })
    expect(sides).toEqual({
        none: 'right',
        come: 'left',
        gone: 'right',
        anothers: 'right',
        turned: 'left',
        forgotten: 'right',
        again: 'left'
    })
})

test('a panel not on the page is searched for once, until the page changes', async ({ page }) => {
    await openTable(page)
    const searched = await page.evaluate(async () => {
        const { side, searches, addPanel } = window.seatPlaces
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        side()
        side()
        await frame()
        side()
        const still = searches()
        addPanel('p1')
        side()
        return { still, changed: searches() }
    })
    expect(searched).toEqual({ still: 1, changed: 2 })
})
