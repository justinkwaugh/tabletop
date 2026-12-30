import { expect, type Page } from '@playwright/test'
import type { TileId } from '@tabletop/roads-and-boats'
import { settle } from './harness.js'

// The harness loads another table for every seat.
async function reseat(page: Page, work: () => Promise<unknown>) {
    const left = await page.evaluateHandle(() => window.roadsSession)
    await work()
    await expect
        .poll(() => page.evaluate((before) => window.roadsSession !== before, left))
        .toBe(true)
    await settle(page)
}

// Each player has a table of their own, and the harness plays the host.
export async function sitAs(page: Page, playerId: string) {
    const view = page.getByLabel('Protected view', { exact: true })
    if (!(await view.isVisible())) {
        await page.getByRole('button', { name: 'Options' }).click()
        const mode = page.getByLabel('Protected mode', { exact: true })
        await reseat(page, () => mode.check({ force: true }))
        await page.mouse.click(4, 90)
        await expect(mode).toBeHidden()
    }
    if ((await view.inputValue()) !== playerId) {
        await reseat(page, () => view.selectOption(playerId))
    }
}

// Waits until what was done shows on the player's own table.
async function act(page: Page, work: () => Promise<unknown>) {
    const checksum = () => page.evaluate(() => window.roadsSession.gameState.actionChecksum)
    const before = await checksum()
    await work()
    await expect.poll(checksum).not.toBe(before)
    await settle(page)
}

export const press = (page: Page, name: string | RegExp) =>
    act(page, () => page.getByRole('button', { name }).first().click())
export const finish = (page: Page) => press(page, /^Done( \d+ left)?$/)

export const move = (page: Page, transporterId: string, to: TileId) =>
    act(page, () =>
        page.evaluate(
            ([id, tile]) => {
                const { cargo, map, gameState } = window.roadsSession
                cargo.take(gameState.transporter(id))
                const mark = map.marks.find((one) => one.tile === tile)
                if (!mark) throw Error(`${id} cannot go to ${tile}`)
                mark.press()
            },
            [transporterId, to]
        )
    )

export async function choose(page: Page, transporterId: string) {
    await page.evaluate((id) => {
        const { cargo, gameState } = window.roadsSession
        cargo.take(gameState.transporter(id))
    }, transporterId)
    await settle(page)
}

export const placeOf = (page: Page, id: string) =>
    page.evaluate((one) => window.roadsSession.gameState.transporter(one).place, id)
export const cargoOf = (page: Page, id: string) =>
    page.evaluate((one) => window.roadsSession.gameState.transporter(one).cargo, id)

export const planned = (page: Page) =>
    page.evaluate(() => window.roadsSession.plannedSteps.map(({ action }) => action.type))
export const undo = (page: Page) => press(page, /^Undo$/)
