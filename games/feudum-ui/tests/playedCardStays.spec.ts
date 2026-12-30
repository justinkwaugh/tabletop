import { expect } from './errorWatch.js'
import { ActionType } from '@tabletop/feudum'
import { boxOf } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { EveryWidth } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { repeatMove, voyageChipPress } from './voyages.js'

interface SlotFrame {
    readonly turn: string | undefined
    readonly hand: boolean
    readonly cards: Readonly<Record<string, string>>
    /** A card still gliding is on its way to it. */
    readonly places: Readonly<Record<string, string>>
    readonly view: number
    readonly table: number
    readonly dark: readonly string[]
    readonly at: number
}

interface SlotWatch {
    readonly frames: SlotFrame[]
    running: boolean
}

declare global {
    interface Window {
        feudumSlot?: SlotWatch
    }
}

const RestMs = 500

const Desks: readonly Width[] = ['desk', 'laptop', 'tablet']

const card = (table: ScenarioTable, kind: string) =>
    table.page.locator(`[data-played-in-hand] [data-played-card="${kind}"]`)
const placeOf = (table: ScenarioTable, kind: string) =>
    table.page.locator(`[data-played-in-hand] [data-played-place="${kind}"]`)

async function watchSlot(table: ScenarioTable) {
    await table.page.evaluate(() => {
        const watch: SlotWatch = { frames: [], running: true }
        window.feudumSlot = watch
        const sample = () => {
            if (!watch.running) {
                return
            }
            const standing = (name: string) =>
                Object.fromEntries(
                    [
                        ...document.querySelectorAll(`[data-played-in-hand] [data-played-${name}]`)
                    ].map((one) => {
                        const { x, y, width } = one.getBoundingClientRect()
                        return [
                            one.getAttribute(`data-played-${name}`),
                            [x, y, width].map((value) => Math.round(value)).join(' ')
                        ]
                    })
                )
            watch.frames.push({
                turn: window.feudumSession.gameState.turnManager.currentTurn()?.playerId,
                hand: document.querySelector('[data-bottom-hand]:not([inert] *)') !== null,
                cards: standing('card'),
                places: standing('place'),
                view:
                    document.querySelector('[data-board-view]')?.getBoundingClientRect().height ??
                    0,
                table:
                    document.querySelector('[data-board-surface]')?.getBoundingClientRect().width ??
                    0,
                dark: [
                    ...document.querySelectorAll('[data-played-in-hand] [data-card-ended]')
                ].flatMap((one) =>
                    getComputedStyle(one).boxShadow === 'none'
                        ? [one.getAttribute('data-played-card') ?? '']
                        : []
                ),
                at: performance.now()
            })
            requestAnimationFrame(sample)
        }
        sample()
    })
}

async function seen(table: ScenarioTable): Promise<readonly SlotFrame[]> {
    return table.page.evaluate(() => {
        const watch = window.feudumSlot
        if (!watch) {
            throw new Error('The slot is watched')
        }
        watch.running = false
        return watch.frames
    })
}

const ofTurn = (frames: readonly SlotFrame[], seat: string) =>
    frames.filter(({ turn, hand }) => turn === seat && !hand)

function ofPlayedCard(frames: readonly SlotFrame[], seat: string): readonly SlotFrame[] {
    const own = frames.filter(({ turn }) => turn === seat)
    const press = own.findIndex(({ cards }) => Object.keys(cards).length > 0)
    expect(press).toBeGreaterThanOrEqual(0)
    const played = own.slice(press)
    expect(played.filter(({ hand }) => hand)).toEqual([])
    return played
}

const placesOf = (frames: readonly SlotFrame[], kind: string) => [
    ...new Set(frames.map(({ cards }) => cards[kind] ?? 'gone'))
]

const seatOf = (table: ScenarioTable) => table.page.evaluate(() => window.feudumFixture.seat)

async function expectGone(table: ScenarioTable) {
    await expect(table.page.locator('[data-played-in-hand]')).toHaveCount(0)
}

async function expectDark(table: ScenarioTable, kind: string) {
    await expect(card(table, kind)).toHaveAttribute('data-card-ended', '')
    await expect(card(table, kind)).toHaveCSS('box-shadow', 'none')
    await expect(
        placeOf(table, kind).locator('button.chip, [data-steps-left], [data-trade-pips]')
    ).toHaveCount(0)
}

async function expectLit(table: ScenarioTable, kind: string) {
    await expect(card(table, kind)).not.toHaveAttribute('data-card-ended')
    await expect(card(table, kind)).not.toHaveCSS('box-shadow', 'none')
}

scenario(
    'R-4.4.1 Contract, Playing a card: an Explore keeps one place through its writs and its rest, and goes with the turn',
    'cards-explore-no-iron',
    async (table) => {
        const seat = await seatOf(table)
        await table.playCard('Explore')
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(3)
        await watchSlot(table)
        await table.press(table.page.locator('[data-writ-fan] [data-writ-offer]').first())
        const frames = ofPlayedCard(await seen(table), seat)
        expect(placesOf(frames, 'explore')).toHaveLength(1)
        expect(placesOf(frames, 'explore')).not.toContain('gone')
        expect(new Set(frames.map(({ view }) => Math.round(view))).size).toBe(1)
        await expectGone(table)
    },
    EveryWidth
)

scenario(
    'R-3.10.1 Contract, Playing a card: an Explore stands from its press where its dealt writs leave it',
    'cards-explore-no-iron',
    async (table) => {
        const seat = await seatOf(table)
        await watchSlot(table)
        await table.playCard('Explore')
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(3)
        const stands = await boxOf(card(table, 'explore'))
        const frames = ofPlayedCard(await seen(table), seat)
        expect([...new Set(frames.map(({ places }) => places['explore'] ?? 'gone'))]).toEqual([
            [stands.x, stands.y, stands.width].map(Math.round).join(' ')
        ])
    },
    EveryWidth
)

scenario(
    'R-3.14.1 Contract, Playing a card: a Conquer keeps its place, lit, while another seat is asked, and dark through the rest',
    'conquer-asks',
    async (table) => {
        const seat = await seatOf(table)
        await table.playCard('Conquer')
        await table.pressPick('pawn:p1:1')
        await watchSlot(table)
        await table.press(table.page.locator('[data-fight-send]'))
        await expect(card(table, 'conquer')).toHaveCount(1)
        await expectLit(table, 'conquer')
        await expect(placeOf(table, 'conquer').locator('button.chip')).toHaveCount(0)
        await table.another('p1', {
            type: ActionType.AnswerAttack,
            revealsInfo: true,
            scrollSpaces: [],
            flipDefend: false
        })
        // R-4.8.2 The answer asks the attacker for its extras: none is added.
        await expectLit(table, 'conquer')
        await table.press(table.page.locator('[data-fight-send]'))
        // R-4.9 The disc it may place for the fight is its last follow-up, turned down.
        await expectLit(table, 'conquer')
        const cross = table.page.locator('[data-board-surface] [data-decline] [role="button"]')
        await table.boardAtRest(cross)
        await table.press(cross)
        const frames = ofPlayedCard(await seen(table), seat)
        expect(placesOf(frames, 'conquer')).toHaveLength(1)
        expect(placesOf(frames, 'conquer')).not.toContain('gone')
        const dark = frames.map((frame) => frame.dark.includes('conquer'))
        const from = dark.indexOf(true)
        expect(from).toBeGreaterThan(0)
        expect(dark.slice(from)).not.toContain(false)
        expect((frames.at(-1)?.at ?? 0) - frames[from].at).toBeGreaterThan(RestMs * 0.8)
        await expectGone(table)
    },
    EveryWidth
)

/** R-3.15 */
const VoyageCards = ['repeat', 'move'] as const

function expectDarkThroughout(frames: readonly SlotFrame[]) {
    for (const kind of VoyageCards) {
        const dark = frames.map((frame) => frame.dark.includes(kind))
        const from = dark.indexOf(true)
        expect(from, `${kind} goes dark`).toBeGreaterThanOrEqual(0)
        expect(dark.slice(from), `${kind} stays dark`).not.toContain(false)
        expect(placesOf(frames.slice(from), kind)).toHaveLength(1)
    }
}

scenario(
    'R-3.7.5 Contract, Playing a card: a Move and its Repeat are dark from the voyage’s question to the turn’s end',
    'voyage-repeat',
    async (table) => {
        const seat = await seatOf(table)
        await repeatMove(table)
        for (const kind of VoyageCards) {
            await expectDark(table, kind)
        }
        await watchSlot(table)
        await table.press(voyageChipPress(table))
        const frames = ofTurn(await seen(table), seat)
        expectDarkThroughout(frames)
        expect(frames[0].dark).toEqual(expect.arrayContaining([...VoyageCards]))
        await expectGone(table)
    },
    EveryWidth
)

scenario(
    'R-3.7-H1 Contract, Playing a card: dark from the step the voyage takes unasked, while its writs are kept, to the turn’s end',
    'voyage-advance',
    async (table) => {
        const seat = await seatOf(table)
        await watchSlot(table)
        await repeatMove(table)
        const writs = table.page.locator('[data-writ-fan] [data-writ-offer]')
        await expect(writs).toHaveCount(2)
        for (const kind of VoyageCards) {
            await expectDark(table, kind)
        }
        await table.press(writs.first().locator('button').first())
        expectDarkThroughout(ofTurn(await seen(table), seat))
        await expectGone(table)
    },
    EveryWidth
)

scenario(
    'R-3.3 Contract, Playing a card: of two cards the first is dark, chipless and ringless as the second comes into play, both keeping their places',
    'undo-two-cards',
    async (table) => {
        const seat = await seatOf(table)
        await table.press(table.twoCards())
        await table.playCard('Tax')
        await table.playCard('Migrate')
        await expectLit(table, 'tax')
        await expectLit(table, 'migrate')
        const [first, second] = [
            await boxOf(card(table, 'tax')),
            await boxOf(card(table, 'migrate'))
        ]
        expect(first.x + first.width).toBeLessThan(second.x)
        await watchSlot(table)
        await table.press(table.forfeit())
        await expectDark(table, 'tax')
        await expectLit(table, 'migrate')
        await expect(placeOf(table, 'migrate').locator('[data-played-forfeit]')).toBeVisible()
        await table.press(card(table, 'tax'))
        await expect(table.page.getByRole('dialog')).toBeVisible()
        await table.page.keyboard.press('Escape')
        await table.press(table.forfeit())
        const frames = ofTurn(await seen(table), seat)
        for (const kind of ['tax', 'migrate']) {
            expect(placesOf(frames, kind)).toHaveLength(1)
            expect(placesOf(frames, kind)).not.toContain('gone')
        }
        await expectGone(table)
    },
    EveryWidth
)

for (const [first, second] of [
    ['Tax', 'Guild'],
    ['Tax', 'Explore'],
    ['Explore', 'Guild']
] as const) {
    scenario(
        `R-3.3 R-3.12 R-4.4.1 Contract, Playing a card: what comes and goes beside ${first}, then ${second}, moves neither`,
        first === 'Explore' ? 'cards-sulfur-explore' : 'cards-sulfur-pouch',
        async (table) => {
            const seat = await seatOf(table)
            await table.press(table.twoCards())
            await table.playCard(first)
            await watchSlot(table)
            await table.playCard(second)
            // R-3.12.1, R-3.10.1 A first Tax with nothing to ask has sent.
            const writs = table.page.locator('[data-writ-fan] [data-writ-offer]')
            if ((await writs.count()) > 0) {
                await table.press(writs.first().locator('button').first())
            }
            await expectDark(table, first.toLowerCase())
            await expectLit(table, second.toLowerCase())
            await table.press(table.forfeit())
            await expectGone(table)
            const frames = ofTurn(await seen(table), seat)
            for (const kind of [first, second].map((name) => name.toLowerCase())) {
                const places = [...new Set(frames.map(({ places }) => places[kind] ?? 'gone'))]
                expect(places, kind).toHaveLength(1)
                expect(places).not.toContain('gone')
            }
        },
        EveryWidth
    )
}

const marksOf = (table: ScenarioTable) =>
    table.page
        .locator('[data-played-in-hand] [data-played-card]')
        .evaluateAll((cards) =>
            cards.map((one) => [
                one.getAttribute('data-played-card'),
                one.hasAttribute('data-card-ended')
            ])
        )

const reload = (table: ScenarioTable) => table.page.evaluate(() => window.feudumFixture.reload())

const stepCard = (table: ScenarioTable, kind: string) =>
    table.page.locator(`[data-history-description] [data-step-card="${kind}"]`)

async function backToPlayed(table: ScenarioTable, kind: string): Promise<void> {
    for (let step = 0; step < 6; step += 1) {
        if ((await stepCard(table, kind).count()) > 0) {
            break
        }
        await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
        await table.settled()
    }
    expect(await table.page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(true)
    await expect(stepCard(table, kind)).toBeVisible()
    await expect(table.page.locator('[data-played-in-hand]')).toHaveCount(0)
}

scenario(
    'R-3.3 Contract, Playing a card: a page loaded again between the two cards shows the first dark once the second is picked',
    'undo-two-cards',
    async (table) => {
        const seat = await seatOf(table)
        await table.page.evaluate(
            async ({ seat, type }) =>
                window.feudumFixture.host.send(seat, { type, kind: 'tax', secondCard: true }),
            { seat, type: ActionType.ForfeitCard }
        )
        await reload(table)
        // The second card is the hand's to pick, as it was before the page was loaded again.
        await expect(table.hand()).toHaveCount(1)
        await table.playCard('Migrate')
        expect(await marksOf(table)).toEqual([
            ['tax', true],
            ['migrate', false]
        ])
    },
    ['desk', 'phone']
)

scenario(
    'R-4.4.1 R-3.3 Contract, Playing a card: with the second card in play, a page loaded again shows the same cards lit and dark, and History View the step’s own small',
    'cards-sulfur-explore',
    async (table) => {
        const offers = table.page.locator('[data-writ-fan] [data-writ-offer]')
        await table.press(table.twoCards())
        await table.playCard('Tax')
        await table.playCard('Explore')
        await table.press(table.forfeit())
        await table.press(table.primary())
        await expect(offers).not.toHaveCount(0)
        // R-3.12 The Tax first waits on what it asks.
        const marks = [
            ['tax', true],
            ['explore', false]
        ]
        expect(await marksOf(table)).toEqual(marks)
        await reload(table)
        await expect(offers).not.toHaveCount(0)
        expect(await marksOf(table)).toEqual(marks)
        await table.press(offers.first().locator('button').first())
        if ((await table.forfeit().count()) > 0) {
            await table.press(table.forfeit())
        }
        await expectGone(table)
        await backToPlayed(table, 'explore')
    },
    ['desk', 'phone']
)

scenario(
    'R-3.15 Contract, Playing a card: a card replayed still stands, lit over its Repeat, when the page is loaded again, and in History View over it in the step shown',
    'repeat-deja-vu-dealt',
    async (table) => {
        const stands = async () => {
            for (const kind of ['repeat', 'explore']) {
                await expect(card(table, kind)).toHaveCount(1)
                await expectLit(table, kind)
            }
        }
        await stands()
        await reload(table)
        await stands()
        await table.press(table.page.locator('[data-writ-fan] [data-writ-offer]').first())
        // R-3.10.2 Shovels & Swords declined: the keep ends the card.
        await table.press(table.page.locator('[data-played-decline]'))
        await expectGone(table)
        await backToPlayed(table, 'explore')
        await expect(stepCard(table, 'explore').locator('.card-stack')).toHaveCount(1)
    },
    ['desk', 'phone']
)

for (const { fixture, label, what, framed } of [
    {
        fixture: 'conquer-asks',
        label: 'Conquer',
        what: 'a card with a line of its own',
        framed: false
    },
    { fixture: 'cards-tax-plain', label: 'Tax', what: 'a Tax and its scroll', framed: true },
    {
        fixture: 'cards-explore-no-iron',
        label: 'Explore',
        what: 'a card that deals writs',
        framed: false
    }
] as const) {
    scenario(
        `Contract, Desk layout: the board’s view and the table in it stay as they are for ${what}, over the hand, at its press and once it is done`,
        fixture,
        async (table) => {
            const kind = label.toLowerCase()
            const seat = await seatOf(table)
            const before = await mapPlace(table)
            await watchSlot(table)
            await table.playCard(label)
            const played = await mapPlace(table)
            const writ = table.page.locator('[data-writ-fan] [data-writ-offer]')
            if ((await writ.count()) > 0) {
                await table.press(writ.first())
            } else if ((await table.forfeit().count()) > 0) {
                await table.press(table.forfeit())
            }
            const all = await seen(table)
            const frames = all.filter(({ turn }) => turn === seat)
            const done = ofPlayedCard(all, seat).filter(({ dark }) => dark.includes(kind))
            expect(done.length).toBeGreaterThan(0)
            expect([...new Set(frames.map(({ view }) => Math.round(view)))]).toEqual([
                Math.round(before.view.height)
            ])
            if (!framed) {
                expect(played.scale).toBeCloseTo(before.scale, 3)
            }
            expect([...new Set(done.map(({ table: width }) => Math.round(width)))]).toEqual([
                Math.round(before.table.width)
            ])
        },
        Desks
    )
}
