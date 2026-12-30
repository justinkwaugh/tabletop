import { expect, test } from './errorWatch.js'
import { ActionType } from '@tabletop/feudum'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const FourCards = ['move', 'tax', 'guild', 'harvest'] as const
const AnotherHand = ['tax', 'guild', 'harvest', 'migrate']
const Finalise = "Long live the king · can't be undone"

scenario('S4 R-3.1-H1 Draft and finalise in any order', 'hands-second-sulfur', async (table) => {
    await table.pickHand(...FourCards)
    await table.press(table.sulfur())
    await expect(table.king()).toHaveAccessibleName(Finalise)

    await table.another('p1', {
        type: ActionType.FinaliseHand,
        revealsInfo: true,
        cards: ['move', 'tax', 'guild', 'harvest', 'migrate'],
        pouchGood: 'saltpeter'
    })
    await expect(table.handPicked()).toHaveCount(4)
    await expect(table.sulfur()).toHaveAttribute('data-sulfur-token', 'on')
    await expect(table.page.locator('[data-finalise-seat], [data-finalise-row]')).toHaveCount(0)
    await expect(table.headerWaiting()).toHaveCount(0)
    // R-3.1-H1 Its pouch good is its own until the reveal.
    const ana = await table.seatPanel('p1')
    await expect(ana.locator('[data-pouch-good]')).toHaveCount(0)
    await table.closeSeatPanel()
    await expect(table.king()).toHaveAccessibleName(Finalise)
})

scenario('S5 R-3.3 A fifth card with the saltpeter', 'hands-first-saltpeter', async (table) => {
    await table.pickHand(...FourCards)
    await expect(table.king()).toBeVisible()
    await table.pickHand('migrate')
    await expect(table.handCard('migrate').locator('[data-hand-pouch="above"]')).toHaveCount(1)
    await expect(table.king()).toBeVisible()
    // R-3.3
    await table.pickHand('migrate')
    await expect(table.page.locator('[data-hand-side] [data-pouch-disc="empty"]')).toHaveCount(1)
    await expect(table.king()).toBeVisible()
    await table.press(table.undo())
    await expect(table.handCard('migrate')).toHaveAttribute('data-picked', '')
    await expect(table.handCard('migrate').locator('[data-hand-pouch="above"]')).toHaveCount(1)
})

scenario('S6 R-3.3 Pouch from barrel refused', 'hands-barrel-sulfur', async (table) => {
    await expect(table.hand()).toBeVisible()
    await expect(table.sulfur()).toHaveCount(0)
    await expect(table.page.getByText("Barrel sulfur can't go in the pouch.")).toHaveCount(0)
})

scenario('S7 R-3.13-H1 No Conquer warning', 'hands-first-saltpeter', async (table) => {
    await table.pickHand('conquer', 'move', 'tax', 'guild')
    await expect(table.page.locator('[data-warning]')).toHaveCount(0)
    await expect(table.page.getByText('Conquer last is forfeited.')).toHaveCount(0)
    await expect(table.king()).toHaveAccessibleName(Finalise)
})

scenario(
    'S8 R-3.1 Waiting chips fade as each seat finalises',
    'hands-first-sulfur',
    async (table) => {
        await table.pickHand(...FourCards)
        await table.press(table.king())
        await expect(table.headerWaiting()).toHaveText(/^Waiting on/)
        const bram = table.headerWaiting().locator('[data-waiting-seat="Bram"]')
        await expect(bram).toHaveCount(1)
        await expect(table.headerWaiting().locator('[data-waiting-seat]')).toHaveCount(2)
        await table.watchFades({ bram: '[data-waiting-seat="Bram"]' })
        await table.another('p2', {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: AnotherHand
        })
        await expect(bram).toHaveCount(0)
        await expect(table.headerWaiting().locator('[data-waiting-seat]')).toHaveCount(1)
        await expect(table.headerWaiting().locator('[data-waiting-seat="Cleo"]')).toHaveCount(1)
        expect((await table.fadesSeen()).bram?.fading).toBe(true)
    }
)

scenario(
    'S8 R-3.1, R-3.1-H1 Finalise is a barrier; pouches are told together',
    'hands-first-sulfur',
    async (table) => {
        await table.pickHand(...FourCards)
        await table.press(table.sulfur())
        await expect(table.king()).toHaveAccessibleName(Finalise)
        await table.press(table.king())
        await expect(table.undo()).toHaveCount(0)
        await expect(table.headerWaiting().locator('[data-waiting-seat]')).toHaveCount(2)
        await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
        await expect(
            table.page.locator(
                '[data-hand-dots] [data-dot], [data-bottom-hand="fan"] [data-hand-card]'
            )
        ).toHaveCount(4)
        await expect(
            table.page.locator('[data-hand-side] [data-pouch-disc="sulfur"]')
        ).toBeVisible()
        await expect(table.king()).toHaveCount(0)
        await expect(
            table.page.locator('[data-hand-set], [data-awaited], [data-round-lead]')
        ).toHaveCount(0)
        const own = await table.seatPanel('p1')
        await expect(own.locator('[data-pouch="committed"]')).toHaveAttribute(
            'data-pouch-good',
            'sulfur'
        )
        await expect(own.locator('[data-pouch="committed"] [aria-label="sealed"]')).toHaveCount(1)
        await table.closeSeatPanel()

        await table.showSeat('p2')
        await expect(table.headerWaiting()).toHaveCount(0)
        await expect(table.hand()).toHaveAttribute('data-hand-mode', 'drafting')
        await expect(table.page.locator('[data-table-header] .title')).toHaveText('Your turn')
        const before = await table.seatPanel('p1')
        await expect(before.locator('[data-pouch-good]')).toHaveCount(0)
        await expect(before.locator('[data-pouch="sealed"]')).toHaveText('')
        await expect(before.locator('[data-pouch="sealed"] [aria-label="sealed"]')).toHaveCount(1)
        await expect(before.locator('[data-hand-backs="4"]')).toHaveCount(0)
        await table.closeSeatPanel()

        for (const playerId of ['p2', 'p3']) {
            await table.another(playerId, {
                type: ActionType.FinaliseHand,
                revealsInfo: true,
                cards: AnotherHand
            })
        }
        const after = await table.seatPanel('p1')
        await expect(after.locator('[data-hand-backs="4"]')).toBeVisible()
        await expect(after.locator('[data-pouch="finalised"]')).toHaveAttribute(
            'data-pouch-good',
            'sulfur'
        )
        await table.closeSeatPanel()
        // R-3.1-H1
        await table.press(table.page.getByRole('tab', { name: 'History' }))
        await expect(
            table.page.locator('[data-history-list]').getByRole('img', {
                name: 'All finalised · pouch goods revealed: Ana sulfur 2 in a row · You, Cleo: none'
            })
        ).toBeVisible()

        // No Action to tell, so nothing turns.
        if (table.phone) return
        await table.press(table.page.getByRole('tab', { name: 'Players' }))
        const panel = await table.seatPanel('p1')
        await expect(panel.locator('[data-pouch="finalised"]')).toHaveCount(1)
        const turns = async (step: () => Promise<void>) => {
            await table.page.evaluate(() => {
                const seen: string[] = []
                Object.assign(window, { feudumPouchTurns: seen })
                const until = performance.now() + 900
                const look = () => {
                    for (const pouch of document.querySelectorAll('[data-seat-section="pouch"]')) {
                        const holder = pouch.parentElement
                        const animations = holder?.getAnimations({ subtree: true }) ?? []
                        if (animations.length > 0) seen.push('animation')
                        if (holder instanceof HTMLElement && holder.style.transform) {
                            seen.push(holder.style.transform)
                        }
                    }
                    if (performance.now() < until) requestAnimationFrame(look)
                }
                requestAnimationFrame(look)
            })
            await step()
            await table.page.waitForTimeout(1000)
            return table.page.evaluate(
                () => (window as unknown as { feudumPouchTurns: string[] }).feudumPouchTurns
            )
        }
        expect(
            await turns(() => table.page.getByRole('button', { name: 'step backwards' }).click())
        ).toEqual([])
        await expect(panel.locator('[data-pouch-good]')).toHaveCount(0)
        expect(
            await turns(() => table.page.getByRole('button', { name: 'go to current' }).click())
        ).toEqual([])
        await expect(panel.locator('[data-pouch="finalised"]')).toHaveCount(1)
    }
)

scenario('S9 R-3.1-H1 Draft survives a reconciliation', 'hands-second-sulfur', async (table) => {
    await table.pickHand(...FourCards)
    await expect(table.handPicked()).toHaveCount(4)
    await table.page.evaluate(
        async (move) => {
            window.feudumFixture.host.sendUnheard('p1', move)
            await window.feudumFixture.host.reconcile('p2')
        },
        { type: ActionType.FinaliseHand, revealsInfo: true, cards: AnotherHand }
    )
    await expect(table.handPicked()).toHaveCount(4)
    await expect(table.king()).toBeVisible()

    await table.press(table.king())
    await table.another('p3', {
        type: ActionType.FinaliseHand,
        revealsInfo: true,
        cards: AnotherHand
    })
    await table.page.evaluate(() => window.feudumFixture.forfeitRound())
    await table.settled()
    await expect(table.hand()).toHaveAttribute('data-hand-mode', 'drafting')
    await expect(table.handPicked()).toHaveCount(0)
})

declare global {
    interface Window {
        feudumPouchWatch?: { readonly before: string[]; readonly observer: MutationObserver }
    }
}

/** A MutationObserver sees every write whatever the frame timing. */
async function pouchTurn(table: ScenarioTable, playerId: string, step: () => Promise<void>) {
    await table.page.evaluate((id) => {
        const before: string[] = []
        const isPouch = (node: Node) =>
            node instanceof HTMLElement &&
            node.closest(`[data-seat-panel="${id}"]`) !== null &&
            node.querySelector(':scope > [data-seat-section="pouch"]') !== null
        const observer = new MutationObserver((records) => {
            for (const record of records) {
                if (isPouch(record.target)) {
                    before.push(record.oldValue ?? '')
                }
            }
        })
        observer.observe(document.body, {
            subtree: true,
            attributeFilter: ['style'],
            attributeOldValue: true
        })
        window.feudumPouchWatch = { before, observer }
    }, playerId)
    await step()
    await table.settled()
    return table.page.evaluate((id) => {
        const pouch = document.querySelector(
            `[data-seat-panel="${id}"] [data-seat-section="pouch"]`
        )?.parentElement
        if (pouch === null || pouch === undefined) {
            throw new Error('The seat panel shows its pouch')
        }
        const watch = window.feudumPouchWatch
        if (watch === undefined) {
            throw new Error('The page kept the watch it set')
        }
        for (const record of watch.observer.takeRecords()) {
            if (record.target === pouch) {
                watch.before.push(record.oldValue ?? '')
            }
        }
        watch.observer.disconnect()
        const written = [...watch.before.slice(1), pouch.getAttribute('style') ?? '']
        const turns = written.flatMap((style) => {
            const turned = style.match(/rotateY\((-?[\d.]+)deg\)/)
            return turned ? [Number(turned[1])] : []
        })
        return { turns, left: pouch.style.transform }
    }, playerId)
}

/** R-3.1-H1 */
async function beforeTheLastFinalise(table: ScenarioTable) {
    await table.pickHand(...FourCards)
    await table.press(table.sulfur())
    await table.press(table.king())
    await table.another('p2', {
        type: ActionType.FinaliseHand,
        revealsInfo: true,
        cards: AnotherHand
    })
    return table.seatPanel('p1')
}

const lastFinalise = (table: ScenarioTable) =>
    table.another('p3', { type: ActionType.FinaliseHand, revealsInfo: true, cards: AnotherHand })

function expectTurned({ turns, left }: { turns: number[]; left: string }) {
    expect(turns.length).toBeGreaterThan(3)
    expect(turns[0]).toBe(90)
    expect(turns.some((degrees) => degrees > 5 && degrees < 85)).toBe(true)
    expect(turns.slice(1).every((degrees, index) => degrees <= turns[index])).toBe(true)
    expect(Math.min(...turns)).toBeLessThan(5)
    expect(left).toBe('')
}

const Seats = {
    desk: { viewport: { width: 1440, height: 900 } },
    phone: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    '390 px phone': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
} as const

for (const [width, use] of Object.entries(Seats)) {
    test.describe(`the pouch turn on a ${width}`, () => {
        test.use(use)
        const problems: string[] = []
        test.beforeEach(({ page }) => {
            problems.length = 0
            page.on('pageerror', (error) => problems.push(error.message))
        })
        test.afterEach(() => expect(problems).toEqual([]))

        test(`R-3.1-H1 the last finalise turns the pouch over on the seat panel, and History's animated step forward turns it again`, async ({
            page
        }) => {
            await openFixture(page, 'hands-first-sulfur')
            const table = new ScenarioTable(page, width !== 'desk')
            const panel = await beforeTheLastFinalise(table)
            await expect(panel.locator('[data-pouch="committed"]')).toHaveCount(1)
            const live = await pouchTurn(table, 'p1', () => lastFinalise(table))
            await expect(panel.locator('[data-pouch="finalised"]')).toHaveCount(1)
            expectTurned(live)

            // As Shift and the step forwards button play it.
            const control = (label: string) => page.locator(`button[aria-label="${label}"]`).first()
            const shown = panel.locator('[data-pouch="finalised"]')
            for (let steps = 0; steps < 3 && (await shown.count()) > 0; steps += 1) {
                await control('step backwards').dispatchEvent('click')
                await table.settled()
            }
            await expect(shown).toHaveCount(0)
            const replayed = await pouchTurn(table, 'p1', async () => {
                await control('step forwards').dispatchEvent('click', { shiftKey: true })
            })
            await expect(panel.locator('[data-pouch="finalised"]')).toHaveCount(1)
            expectTurned(replayed)
        })

        test('R-3.1-H1 with reduced motion the pouch shows its good at once: nothing turns', async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await openFixture(page, 'hands-first-sulfur')
            const table = new ScenarioTable(page, width !== 'desk')
            const panel = await beforeTheLastFinalise(table)
            const still = await pouchTurn(table, 'p1', () => lastFinalise(table))
            await expect(panel.locator('[data-pouch="finalised"]')).toHaveAttribute(
                'data-pouch-good',
                'sulfur'
            )
            expect(still).toEqual({ turns: [], left: '' })
        })
    })
}
