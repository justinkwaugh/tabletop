import { expect, test, type Page } from '@playwright/test'
import { Good, TransporterKind, type RoadsAndBoatsGameState } from '@tabletop/roads-and-boats'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    expectNoErrors,
    openScenario,
    placeTransporter,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const SMALL = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }

function choose(page: Page, kind: TransporterKind) {
    return page
        .getByRole('button', { name: new RegExp(`^Choose (the|your) ${kind}`) })
        .filter({ visible: true })
        .first()
        .click()
}

function mineAt(state: RoadsAndBoatsGameState, place: string, count: number) {
    const mine = state.transporters.filter(({ playerId, kind }) => {
        return playerId === 'ann' && kind !== TransporterKind.Raft && kind !== TransporterKind.Plane
    })
    for (const { id } of mine.slice(0, count)) placeTransporter(state, id, { place })
}

for (const [screen, use] of Object.entries({ phone: PHONE, 'phone on its side': SIDEWAYS })) {
    test.describe(`a crowded tile on a ${screen}`, () => {
        test.use(use)

        test('shows its goods and its transporters beside each other', async ({ page }) => {
            const goods = Object.values(Good).slice(0, 10)
            await openScenario(page, 'Fly a plane', (state) => {
                state.ground['1,3/0'] = goods.map((good) => ({ good, count: 2 }))
                mineAt(state, '1,3/0', 5)
            })
            await pressTile(page, '1,3')
            await settle(page)
            const ground = page.locator('.on')
            await expect(ground.locator('.lie > *')).toHaveCount(goods.length)
            const covered = await ground.evaluate((on) => {
                const boxes = (selector: string) =>
                    [...on.querySelectorAll(selector)].map((one) => one.getBoundingClientRect())
                const pieces = boxes('.crowd > *')
                return boxes('.lie > *').filter((good) =>
                    pieces.some(
                        (piece) =>
                            good.left < piece.right &&
                            piece.left < good.right &&
                            good.top < piece.bottom &&
                            piece.top < good.bottom
                    )
                ).length
            })
            expect(covered).toBe(0)
        })
    })
}

for (const [screen, use] of Object.entries({
    'small phone': SMALL,
    'phone on its side': SIDEWAYS
})) {
    test.describe(`a question on a ${screen}`, () => {
        test.use(use)

        test('comes with its answers in sight', async ({ page }) => {
            await openScenario(page, 'Share a manager')
            for (const name of ['Not this turn', 'Use the manager']) {
                await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
            }
            await openScenario(page, 'Retire for truck')
            await expect(page.getByRole('button', { name: /^Give up the new/ })).toBeInViewport({
                ratio: 1
            })
        })
    })
}

test.describe('a tile to build on, on a phone', () => {
    test.use(PHONE)

    test('shows first what lies there', async ({ page }) => {
        await openScenario(page, 'Building', (state) => {
            placeTransporter(state, 'ann:8', { place: '1,8/0' })
            state.ground['1,8/0'] = [
                { good: Good.Boards, count: 4 },
                { good: Good.Stone, count: 4 }
            ]
        })
        await page.evaluate(() => window.roadsSession.lookAt('1,8'))
        const ground = page.getByRole('region', { name: 'Building' })
        for (const good of [Good.Boards, Good.Stone]) {
            await expect(ground.getByTitle(good, { exact: true }).first()).toBeInViewport({
                ratio: 1
            })
        }
    })
})

test.describe('the banks of a river from east to west', () => {
    test.use(PHONE)

    test('are named, where the player chooses one and where not', async ({ page }) => {
        await openScenario(page, 'Fly a plane', (state) => {
            const raft = state.transporters.find(({ id, kind }) => {
                return id.startsWith('ann') && kind === TransporterKind.Raft
            })
            if (!raft) throw Error('There is a raft')
            placeTransporter(state, raft.id, { place: '2,2/r0' })
        })
        await pressTile(page, '2,2')
        const ground = page.getByRole('region', { name: 'Pasture' })
        await expect(ground.getByText('North', { exact: true })).toBeVisible()
        await expect(ground.getByText('South', { exact: true })).toBeVisible()
        await choose(page, TransporterKind.Raft)
        await expect(page.getByRole('button', { name: 'Unload on the north bank' })).toHaveText(
            'Unload north'
        )
        await expect(page.getByRole('button', { name: 'Unload on the south bank' })).toHaveText(
            'Unload south'
        )
    })
})

test.describe('on a computer', () => {
    test.use(DESK)

    test('a press on a transporter sends a plane in the air to its tile', async ({ page }) => {
        await openScenario(page, 'Fly a plane', (state) => mineAt(state, '3,4/0', 1))
        await choose(page, TransporterKind.Plane)
        await pressTile(page, '3,5')
        await settle(page)
        const off = await page.evaluate(() => {
            const { map, cargo } = window.roadsSession
            const donkey = map.arrangement.standing.find(({ transporters }) =>
                transporters.some(({ id, place }) => id !== cargo.hand?.id && place === '3,4/0')
            )
            if (!donkey) throw Error('The donkey stands there')
            const [q, r] = [3, 4]
            return {
                dx: donkey.at.x - 356 * (q + r / 2),
                dy: donkey.at.y - (356 / Math.sqrt(3)) * 1.5 * r
            }
        })
        await pressTile(page, '3,4', off.dx, off.dy)
        await settle(page)
        const hand = await page.evaluate(() => {
            const { hand } = window.roadsSession.cargo
            return hand && { kind: hand.kind, place: hand.place }
        })
        expect(hand).toEqual({ kind: TransporterKind.Plane, place: '3,4/0' })
    })

    test('no step of the history is cut off', async ({ page }) => {
        await openScenario(page, 'Turn five')
        for (let step = 0; step < 20; step += 1) {
            await page.keyboard.press('ArrowLeft')
            const note = page.locator('.note')
            await expect(note).toBeVisible()
            const hidden = await note.evaluate((box) => box.scrollHeight - box.clientHeight)
            expect(hidden, `step ${step}`).toBeLessThanOrEqual(0)
        }
    })

    test('goods that have moved keep a transporter where it is, and it says why', async ({
        page
    }) => {
        await openScenario(page, 'Fly a plane', (state) => {
            const [donkey, other] = state.transporters.filter(({ id }) => id.startsWith('ann'))
            const movedBy = [{ playerId: 'ann', transporterId: other.id }]
            placeTransporter(state, donkey.id, {
                kind: TransporterKind.Donkey,
                cargo: [{ good: Good.Gold, count: 1, movedBy }]
            })
        })
        await page.evaluate(() => {
            const { cargo } = window.roadsSession
            cargo.take(cargo.fleet[0])
        })
        await expect(
            page.getByText('The donkey cannot go anywhere with goods that have already moved')
        ).toBeVisible()
    })

    test('says that nothing can be built before anything was', async ({ page }) => {
        await openScenario(page, 'Ferry for another')
        await expect(page.getByText('You cannot build anything now.')).toBeVisible()
    })
})
