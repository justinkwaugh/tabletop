import { expect, type Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { EveryWidth } from './pressable.js'
import { openFixture, scenario, type ScenarioTable, type Width } from './scenarioTable.js'

interface Frame {
    readonly at: number
    readonly turn: string | undefined
    readonly chips: number
    readonly lit: number
    readonly veiled: boolean
    readonly popup: boolean
    readonly grown: readonly (readonly [x: number, y: number, width: number])[]
    readonly line: boolean
    /** One that has landed on the board stands there till the state shows. */
    readonly copies: number
    readonly tags: number
    readonly counts: string
    readonly scroll: boolean
    readonly card:
        { readonly ended: boolean; readonly glows: boolean; readonly at: string } | undefined
    readonly seatCard: boolean
}

interface EndingWatch {
    readonly frames: Frame[]
    pressedAt: number
    pressedInRest: boolean
    running: boolean
}

declare global {
    interface Window {
        feudumEnding?: EndingWatch
    }
}

const RestMs = 500
const CloseMs = 200
/** Three pieces of a side, 0.09 s apart, each 0.7 s in the air. */
const ThreeLandMs = 880
const CloseMovesPx = 20
/** A frame or two late on a busy machine is no lateness. */
const SlackMs = 120

async function watch(table: ScenarioTable): Promise<void> {
    await table.page.evaluate(() => {
        const ending: EndingWatch = {
            frames: [],
            pressedAt: 0,
            pressedInRest: false,
            running: true
        }
        window.feudumEnding = ending
        window.addEventListener(
            'click',
            () => {
                ending.pressedAt ||= performance.now()
            },
            { capture: true, once: true }
        )
        const count = (selector: string) => document.querySelectorAll(selector).length
        const shown = (selector: string) =>
            [...document.querySelectorAll(selector)].some((one) =>
                one.checkVisibility({ visibilityProperty: true })
            )
        const placeOf = (element: Element) => {
            const { x, y } = element.getBoundingClientRect()
            return `${Math.round(x)} ${Math.round(y)}`
        }
        const places = new Map<string | null, string>()
        const moving = () =>
            [...document.querySelectorAll('[data-flight]')].filter((copy) => {
                const { visibility, transform } = getComputedStyle(copy)
                const id = copy.getAttribute('data-flight')
                const stood = places.get(id) === transform
                places.set(id, transform)
                return visibility !== 'hidden' && !stood
            }).length
        const sample = () => {
            if (!ending.running) {
                return
            }
            const card: Element | undefined = [
                ...document.querySelectorAll('[data-played-card]')
            ].at(-1)
            ending.frames.push({
                at: performance.now(),
                turn: window.feudumSession.gameState.turnManager.currentTurn()?.playerId,
                chips: count(
                    '[data-played-slot] button.chip, [data-played-slot] [data-steps-left], [data-played-slot] [data-trade-pips], [data-played-slot] [data-markers-left]'
                ),
                lit: count('[data-board-surface] [data-pick-role="lit"]'),
                veiled: count('[data-board-surface] [data-dim-veil]') > 0,
                popup: count('[data-board-popup]') > 0,
                grown: [...document.querySelectorAll('[data-guild-grown]')].map((board) => {
                    const { x, y, width } = board.getBoundingClientRect()
                    return [x, y, width] as const
                }),
                line: shown('[data-action-panel] [data-flow-line]'),
                copies: moving(),
                tags: count('[data-plate-tag]'),
                counts: [...document.querySelectorAll('[data-plate-cell]')]
                    .map((cell) => cell.getAttribute('data-plate-count'))
                    .join(),
                scroll: count('[data-tax-scroll]') > 0,
                card: card
                    ? {
                          ended: card.hasAttribute('data-card-ended'),
                          glows: getComputedStyle(card).boxShadow !== 'none',
                          at: placeOf(card)
                      }
                    : undefined,
                seatCard: count('[data-seat-card][data-card-ended]') > 0
            })
            requestAnimationFrame(sample)
        }
        sample()
    })
}

async function watched(
    table: ScenarioTable,
    act: () => Promise<void>
): Promise<{ readonly frames: readonly Frame[]; readonly pressedAt: number }> {
    await watch(table)
    await act()
    await table.settled()
    return table.page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        const ending = window.feudumEnding
        if (!ending) {
            throw new Error('The ending was watched')
        }
        ending.running = false
        return { frames: ending.frames, pressedAt: ending.pressedAt }
    })
}

function expectEnding(
    { frames, pressedAt }: { readonly frames: readonly Frame[]; readonly pressedAt: number },
    { flies = true, dims = true }: { readonly flies?: boolean; readonly dims?: boolean } = {}
) {
    const before = frames.filter(({ at }) => at < pressedAt)
    const after = frames.filter(({ at }) => at >= pressedAt)
    const turn = before.at(-1)?.turn
    const ending = after.filter((frame) => frame.turn === turn)
    const next = after.find((frame) => frame.turn !== turn)
    assertExists(next, 'The turn passes on')

    expect(before.some(({ card }) => card?.ended)).toBe(false)
    expect(before.at(-1)?.veiled).toBe(dims)

    const still = ending.filter(({ at }) => at > pressedAt + SlackMs)
    expect(still.length).toBeGreaterThan(0)
    for (const frame of still) {
        expect(frame).toMatchObject({
            chips: 0,
            lit: 0,
            veiled: false,
            popup: false,
            line: false
        })
    }
    const closed = ending.filter(({ at }) => at > pressedAt + CloseMs + SlackMs)
    expect(closed.every(({ grown }) => grown.length === 0)).toBe(true)

    const flying = ending.filter(({ copies }) => copies > 0)
    expect(flying.length > 0).toBe(flies)
    const dark = ending.filter(({ card }) => card?.ended)
    const [first] = dark
    assertExists(first, 'The played card goes dark')
    const landed = flying.at(-1)?.at ?? pressedAt
    expect(first.at).toBeGreaterThanOrEqual(landed)
    expect(first.at - landed).toBeLessThan(flies ? SlackMs : Infinity)
    expect(dark.every(({ card }) => card?.glows === false)).toBe(true)
    expect(ending.slice(ending.indexOf(first)).every(({ card }) => card?.ended)).toBe(true)
    expect(new Set(dark.map(({ card }) => card?.at)).size).toBe(1)
    expect(new Set(dark.map(({ counts }) => counts)).size).toBe(1)

    expect(next.at - first.at).toBeGreaterThan(RestMs - SlackMs)
    expect(next.at - first.at).toBeLessThan(RestMs + 2 * SlackMs)
    return { before, ending, dark, next }
}

async function pressed(table: ScenarioTable, target: Locator): Promise<void> {
    await (table.phone ? target.tap() : target.click())
}

async function oneGoodLeft(table: ScenarioTable): Promise<Locator> {
    await table.playCard('Guild')
    await table.pressPick('guild:merchant')
    await expect(table.grownGuild()).toBeVisible()
    await table.settled()
    const lit = (name: string) =>
        table
            .grownGuild()
            .locator(`[data-trade-piece][data-trade-role="lit"][aria-label^="${name},"]`)
            .first()
    await table.press(lit('Iron'))
    await table.press(lit('Iron'))
    return lit('Wood')
}

const reinforcementsCross = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-decline] [role="button"]')

const typesSent = (table: ScenarioTable) =>
    table.page.evaluate(() =>
        window.feudumSession.actions
            .filter(({ playerId }) => playerId !== undefined)
            .map(({ type }) => type)
    )

scenario(
    'S40a R-4.6.3 a trade’s third good: the board closes into its place, the goods land, the card rests dark',
    'guild-merchant-trade-members',
    async (table) => {
        const good = await oneGoodLeft(table)
        const sent = (await typesSent(table)).length
        const seen = await watched(table, () => pressed(table, good))
        const { before, ending, dark } = expectEnding(seen)
        // The payment flies beside the goods.
        expect(dark[0].at - seen.pressedAt).toBeLessThan(ThreeLandMs + 2 * SlackMs)
        expect(dark[0].tags).toBeGreaterThan(0)
        const full = before.at(-1)?.grown[0]
        assertExists(full, 'The Merchant board stands grown')
        const gone = ending.flatMap(({ grown }) =>
            grown.map((at) => Math.max(...at.map((value, index) => Math.abs(value - full[index]))))
        )
        expect(Math.max(...gone)).toBeGreaterThan(CloseMovesPx)
        expect(ending.some(({ tags }) => tags > 0)).toBe(true)
        expect((await typesSent(table)).slice(sent)).toEqual(['GuildAction'])
    },
    EveryWidth
)

scenario(
    'S22 R-3.12-H1 a Tax with Reinforcements: the scroll stays through the coins, and is gone as the rest ends',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        const knight = table.page
            .locator('[data-board-surface] [data-pick^="pawn:"][data-pick-role="lit"]')
            .locator('[role="button"]')
            .first()
        await table.boardAtRest()
        await expect(knight).toBeInViewport()
        const { dark, next } = expectEnding(await watched(table, () => pressed(table, knight)))
        expect(dark[0].scroll).toBe(true)
        expect(dark[0].tags).toBeGreaterThan(0)
        expect(next.scroll).toBe(false)
    },
    EveryWidth
)

scenario(
    'R-3.12 a Tax that asks nothing ends at its own card’s press, the same way',
    'cards-tax-plain',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('tax')
        }
        const { dark, next } = expectEnding(
            await watched(table, () => pressed(table, table.card('Tax'))),
            { dims: false }
        )
        expect(dark[0].scroll).toBe(true)
        expect(dark[0].tags).toBeGreaterThan(0)
        expect(next.scroll).toBe(false)
    },
    EveryWidth
)

scenario(
    'S17 R-3.9.1 an Improve ends at the disc picked in its popup',
    'cards-improve-farm',
    async (table) => {
        await table.playCard('Improve')
        const [farm] = Object.keys(await table.litChips())
        await table.pressPick(farm)
        expectEnding(
            await watched(table, () => pressed(table, table.popupRow('Town disc, back: outpost')))
        )
    },
    EveryWidth
)

scenario(
    'S25 R-3.7.1 a Move ends at the step that spends the last of them',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await table.boardAtRest()
        const step = table.pick('space.forest.3').or(table.pick('space:space.forest.3'))
        const button = step.locator('[role="button"]').first()
        await expect(button).toBeInViewport()
        expectEnding(await watched(table, () => pressed(table, button)), { flies: false })
    },
    EveryWidth
)

scenario(
    'R-3.2 one screen for all seats: the same order, then the next seat’s hand',
    'cards-tax-knight',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        await table.boardAtRest()
        await table.playCard('Tax')
        await table.boardAtRest()
        expectEnding(await watched(table, () => pressed(table, reinforcementsCross(table))))
        await expect(table.hand()).toBeVisible()
    },
    EveryWidth
)

scenario(
    'R-3.2 a watching seat sees the same ending on the acting seat’s card, with the same rest',
    'cards-tax-knight',
    async (table) => {
        const seat = await table.page.evaluate(() => window.feudumFixture.seat)
        const other = await table.page.evaluate(() => {
            const { host, seat: acting } = window.feudumFixture
            return host.order.find((playerId) => playerId !== acting) ?? ''
        })
        await table.showSeat(other)
        await table.boardAtRest()
        const { frames } = await watched(table, () =>
            table.page.evaluate(
                (id) =>
                    window.feudumFixture.host.send(id, {
                        type: 'Tax',
                        collect: true
                    } as Parameters<typeof window.feudumFixture.host.send>[1]),
                seat
            )
        )
        const dark = frames.filter(({ seatCard }) => seatCard)
        const landed = frames.findLast(({ copies }) => copies > 0)
        const next = frames.find(({ turn }) => turn !== seat)
        assertExists(landed, 'The coins fly')
        assertExists(next, 'The turn passes on')
        expect(dark[0].at).toBeGreaterThanOrEqual(landed.at)
        expect(next.at - dark[0].at).toBeGreaterThan(RestMs - SlackMs)
        expect(next.at - dark[0].at).toBeLessThan(RestMs + 2 * SlackMs)
    },
    ['desk', 'laptop', 'tablet']
)

scenario(
    'S65 reduced motion: the pieces are placed, the card goes dark, and the half second is kept',
    'guild-merchant-trade-members',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        const good = await oneGoodLeft(table)
        const seen = await watched(table, () => pressed(table, good))
        const turn = seen.frames[0].turn
        const dark = seen.frames.filter(({ card }) => card?.ended)
        const next = seen.frames.find((frame) => frame.turn !== turn)
        assertExists(next, 'The turn passes on')
        expect(next.at - dark[0].at).toBeGreaterThan(RestMs - SlackMs)
        expect(next.at - seen.pressedAt).toBeLessThan(RestMs + 3 * SlackMs)
        expect(seen.frames.every(({ grown }) => grown.length < 2)).toBe(true)
    },
    ['desk', 'phone']
)

const hotseat = async (table: ScenarioTable) => {
    await table.page.evaluate(() => window.feudumFixture.showAll())
    await table.boardAtRest()
    await table.playCard('Tax')
    await table.boardAtRest()
}

const result = (table: ScenarioTable) =>
    table.page.evaluate(() => ({
        sent: window.feudumSession.actions.map(({ type, playerId }) => `${playerId}:${type}`),
        card: window.feudumSession.turn.card,
        turn: window.feudumSession.gameState.turnManager.currentTurn()?.playerId
    }))

scenario(
    'R-3.2 a press in the rest ends it at once, and sends what it would have sent after it',
    'cards-tax-knight',
    async (table) => {
        await hotseat(table)
        await table.press(reinforcementsCross(table))
        const card = table.page
            .locator('[data-hand-mode="playing"] [data-hand-card] button.face')
            .nth(1)
        await expect(card).toBeVisible()
        await table.handAtRest()
        const box = await card.boundingBox()
        assertExists(box, 'The next seat’s hand stands')
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 3 }
        const tap = async () => {
            await (table.phone
                ? table.page.touchscreen.tap(at.x, at.y)
                : table.page.mouse.click(at.x, at.y))
        }
        const idle = await result(table)
        await tap()
        await table.settled()
        const after = await result(table)
        expect(after).not.toEqual(idle)

        await openFixture(table.page, 'cards-tax-knight')
        await hotseat(table)
        await watch(table)
        await table.page.evaluate(() => {
            window.addEventListener(
                'pointerdown',
                () => {
                    const ending = window.feudumEnding
                    if (ending && window.feudumSession.cardEnds.resting) {
                        ending.pressedInRest = true
                        ending.pressedAt = performance.now()
                    }
                },
                { capture: true }
            )
        })
        await pressed(table, reinforcementsCross(table))
        await table.page.waitForFunction(() => window.feudumSession.cardEnds.resting)
        await tap()
        await table.settled()
        const ending = await table.page.evaluate(() => {
            const seen = window.feudumEnding
            if (!seen) {
                throw new Error('The ending was watched')
            }
            seen.running = false
            const { frames, pressedAt, pressedInRest } = seen
            return { pressedAt, pressedInRest, frames }
        })
        expect(ending.pressedInRest).toBe(true)
        const next = ending.frames.find(({ turn }) => turn === after.turn)
        assertExists(next, 'The next turn shows')
        expect(next.at - ending.pressedAt).toBeLessThan(SlackMs)
        expect(await result(table)).toEqual(after)
    },
    EveryWidth
)

const Own: readonly Width[] = ['desk', 'phone']

scenario(
    'S66 Undo through the rest: it takes the whole card back, as it does after it',
    'cards-tax-plain',
    async (table) => {
        const before = await typesSent(table)
        await table.startCard('Tax')
        await table.page.waitForFunction(() => window.feudumSession.cardEnds.resting)
        await pressed(table, table.undo())
        await table.settled()
        expect(await typesSent(table)).toEqual(before)
        await expect(table.page.locator('[data-card-ended]')).toHaveCount(0)
        await expect(table.hand()).toBeVisible()
    },
    Own
)
