import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'
import { openFixture, scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { foldedWrits } from './writSteps.js'

const EverySize: readonly Width[] = ['desk', 'phone', 'upright', 'sideways', 'narrow']

const slot = (table: ScenarioTable) => table.page.locator('[data-played-in-hand]')
const cardIn = (table: ScenarioTable, kind: string) =>
    slot(table).locator(`[data-played-card="${kind}"]`)

const fillOf = (table: ScenarioTable, playerId: string): Promise<string> =>
    table.page.evaluate((id) => window.feudumSession.paintOf(id).fill, playerId)

/** In the fights' fixtures Bram (p2) attacks Ana's (p1's) knight, and Cleo (p3) watches. */
const Attack = {
    type: ActionType.Conquer,
    spaceId: 'space.forest.2',
    target: { kind: 'pawn', n: 1, playerId: 'p1' },
    revealsInfo: true
} as const
const TradeTwoIron = {
    type: ActionType.GuildAction,
    guildId: 'merchant',
    fn: 'trade',
    params: { goods: ['iron', 'iron'] }
} as const

const colourOf = (table: ScenarioTable, value: string): Promise<string> =>
    table.page.evaluate((colour) => {
        const probe = document.createElement('i')
        probe.style.color = colour
        document.querySelector('.feudum-table')?.append(probe)
        const { color } = getComputedStyle(probe)
        probe.remove()
        return color
    }, value)

async function expectRingedThroughout(
    table: ScenarioTable,
    frames: readonly WatchedFrame[],
    playerId: string
) {
    const colour = await colourOf(table, await fillOf(table, playerId))
    const lit = frames.flatMap(({ shadow }) => (shadow === undefined ? [] : [shadow]))
    expect(lit.length).toBeGreaterThan(5)
    for (const shadow of new Set(lit)) {
        expect(shadow.split(colour).length - 1, shadow).toBe(2)
    }
    expect(new Set(frames.map(({ buttons }) => buttons))).toEqual(new Set([0]))
}

async function expectWatchedCard(table: ScenarioTable, kind: string, playerId: string) {
    await expect(slot(table)).toHaveAttribute('data-played-of', playerId)
    await expect(cardIn(table, kind)).toBeVisible()
    await table.boardAtRest(cardIn(table, kind))
    await expect(slot(table).locator('button')).toHaveCount(0)
    await expect(slot(table).locator('[role="img"][data-steps-left], .markers')).toHaveCount(0)
    const drawn = await cardIn(table, kind).evaluate(
        (card, colour) => {
            const { boxShadow, animationName } = getComputedStyle(card)
            return { rings: boxShadow.split(colour).length - 1, shadow: boxShadow, animationName }
        },
        await colourOf(table, await fillOf(table, playerId))
    )
    expect(drawn.rings, drawn.shadow).toBe(2)
    expect(drawn.animationName).toBe('none')
}

interface WatchedFrame {
    readonly turn: string | undefined
    readonly of: string | null
    readonly cards: readonly string[]
    readonly shadow: string | undefined
    readonly buttons: number
    readonly place: string
    readonly at: number
    /** R-4.8 */
    readonly rings: number
    readonly dawnRings: number
    /** R-4.12 */
    readonly dawn: 'steps' | 'table' | undefined
    readonly across: number
    readonly writs: readonly string[]
}

async function framesOf(
    table: ScenarioTable,
    during: () => Promise<void>
): Promise<readonly WatchedFrame[]> {
    await table.page.evaluate(() => {
        const frames: WatchedFrame[] = []
        const watch = { frames, running: true }
        Object.assign(window, { feudumWatched: watch })
        const sample = () => {
            if (!watch.running) {
                return
            }
            const standing = document.querySelector('[data-played-in-hand]')
            const lit = standing?.querySelector('[data-played-card]:not([data-card-ended])')
            const places = ['[data-board-view]', '[data-board-surface]'].map((one) => {
                const { x, y, width, height } = document
                    .querySelector(one)
                    ?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 }
                return [x, y, width, height].map((value) => Math.round(value)).join(' ')
            })
            frames.push({
                turn: window.feudumSession.gameState.turnManager.currentTurn()?.playerId,
                of: standing?.getAttribute('data-played-of') ?? null,
                cards: [
                    ...document.querySelectorAll('[data-played-in-hand] [data-played-card]')
                ].map(
                    (card) =>
                        `${card.getAttribute('data-played-card')}${card.hasAttribute('data-card-ended') ? ' dark' : ''}`
                ),
                writs: [...document.querySelectorAll('[data-flat-writs] [data-mat-writ]')].map(
                    (writ) => {
                        const { x, y, width } = writ.getBoundingClientRect()
                        return [x, y, width].map((value) => Math.round(value)).join(' ')
                    }
                ),
                across:
                    document.querySelector('[data-board-surface]')?.getBoundingClientRect().width ??
                    0,
                shadow: lit ? getComputedStyle(lit).boxShadow : undefined,
                rings: document.querySelectorAll(
                    '[data-board-surface] [data-pick-role="being-decided"]'
                ).length,
                dawnRings: document.querySelectorAll('[data-step-ring]').length,
                dawn: document.querySelector('[data-dawn-table]')
                    ? 'table'
                    : document
                            .querySelector('[data-table-header] .said')
                            ?.textContent?.trim()
                            .startsWith('Dawn')
                      ? 'steps'
                      : undefined,
                buttons: standing?.querySelectorAll('button').length ?? 0,
                place: places.join(' / '),
                at: performance.now()
            })
            requestAnimationFrame(sample)
        }
        sample()
    })
    await during()
    await table.settled()
    return table.page.evaluate(() => {
        const watch: { frames: WatchedFrame[]; running: boolean } = Reflect.get(
            window,
            'feudumWatched'
        )
        watch.running = false
        return watch.frames
    })
}

const changesOf = (frames: readonly WatchedFrame[]): readonly string[] =>
    frames
        .map(({ of, cards }) => (cards.length > 0 ? `${of}: ${cards.join(', ')}` : 'empty'))
        .filter((held, at, all) => held !== all[at - 1])

const drawnTable = (table: ScenarioTable): Promise<string> =>
    table.page.evaluate(() => {
        const root = document.querySelector('.feudum-table')
        const boxes = [...(root?.querySelectorAll('*') ?? [])].map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect()
            return [x, y, width, height].map((value) => value.toFixed(1)).join(' ')
        })
        return `${root?.outerHTML ?? ''}\n${boxes.join('\n')}`
    })

interface Length {
    readonly action: string | undefined
    readonly seconds: number
}

/** By its own timeline. */
async function timeChanges(table: ScenarioTable) {
    await table.page.evaluate(() => {
        const { feudumSession: session } = window
        const lengths: Length[] = []
        Object.assign(window, { feudumLengths: lengths })
        session.addGameStateChangeListener(async ({ action, animationContext }) => {
            const play = animationContext.play.bind(animationContext)
            animationContext.play = () => {
                const seconds = animationContext.actionTimeline.duration()
                lengths.push({ action: action?.type, seconds })
                return play()
            }
        })
    })
}

const lengthsOf = (table: ScenarioTable): Promise<readonly Length[]> =>
    table.page.evaluate(() => Reflect.get(window, 'feudumLengths'))

async function fightSeen(
    table: ScenarioTable,
    holdsDefend: boolean
): Promise<{ readonly pages: readonly string[]; readonly lengths: readonly Length[] }> {
    await openFixture(table.page, 'conquer-asks')
    await table.page.evaluate((defends) => {
        window.feudumFixture.host.edit((state) => {
            const asked = state.getPlayerState('p1')
            const others = (asked.hand ?? []).filter((kind) => kind !== 'defend')
            asked.hand = [...others.slice(0, asked.handCount - 1), defends ? 'defend' : 'repeat']
        })
    }, holdsDefend)
    await table.showSeat('p3')
    await table.boardAtRest()
    await timeChanges(table)
    const pages = [await drawnTable(table)]
    await table.another('p2', Attack)
    await expect(cardIn(table, 'conquer')).toBeVisible()
    await table.boardAtRest(slot(table))
    pages.push(await drawnTable(table))
    await table.another('p1', {
        type: ActionType.AnswerAttack,
        flipDefend: false,
        revealsInfo: true
    })
    await table.boardAtRest()
    pages.push(await drawnTable(table))
    return { pages, lengths: await lengthsOf(table) }
}

scenario(
    "R-3.14-H1 a watcher's page through a fight is the same, in marks, sizes and length, whether the asked seat holds Defend or not",
    'conquer-asks',
    async (table) => {
        const held = await fightSeen(table, true)
        const none = await fightSeen(table, false)
        expect(held.pages).toHaveLength(3)
        for (const [at, page] of held.pages.entries()) {
            expect(page === none.pages[at], `what is shown at ${at} is the same`).toBe(true)
        }
        const actions = [ActionType.Conquer, ActionType.AnswerAttack]
        expect(held.lengths.map(({ action }) => action)).toEqual(actions)
        expect(none.lengths.map(({ action }) => action)).toEqual(actions)
        for (const [at, { action, seconds }] of held.lengths.entries()) {
            // A card's glide ends by the clock, so its few milliseconds of drawing are in its
            // length.
            const apart = Math.abs(seconds - (none.lengths[at]?.seconds ?? 0))
            expect(apart, `${action} plays as long`).toBeLessThan(0.03)
        }
    },
    ['desk', 'phone']
)

async function changedWhileDrafting(
    table: ScenarioTable,
    playerId: string,
    kinds: readonly ('move' | 'conquer' | 'guild' | 'tax' | 'repeat')[],
    /** R-3.15 */
    replays: readonly ('move' | 'explore')[] = []
): Promise<readonly string[]> {
    return table.page.evaluate(
        async ([seat, cards, again]) => {
            const { host } = window.feudumFixture
            const own = await host.openSeat(seat)
            const watched = document.querySelector('.feudum-table')
            if (!watched) {
                throw new Error('A table is shown')
            }
            const changed: string[] = []
            const observer = new MutationObserver((records) =>
                changed.push(...records.map(({ type, attributeName }) => attributeName ?? type))
            )
            observer.observe(watched, {
                attributes: true,
                characterData: true,
                childList: true,
                subtree: true
            })
            if (cards.length > 1) {
                own.pressTwoCards()
            }
            for (const kind of cards) {
                await own.playFromHand(kind)
            }
            if (own.playedSlot.length !== cards.length) {
                throw new Error('The seat holds its picks')
            }
            await new Promise((resolve) => setTimeout(resolve, 900))
            for (const kind of again) {
                await own.replayFromHand(kind)
                if (own.playedSlot.length !== cards.length + 1) {
                    throw new Error('The seat holds the card it replays')
                }
                await new Promise((resolve) => setTimeout(resolve, 900))
                await own.undo()
            }
            for (let picks = cards.length; picks > 0; picks -= 1) {
                await own.undo()
            }
            await new Promise((resolve) => setTimeout(resolve, 300))
            observer.disconnect()
            return changed
        },
        [playerId, kinds, replays] as const
    )
}

for (const [fixture, playerId, kinds] of [
    ['undo-two-cards', 'p1', ['move']],
    ['undo-two-cards', 'p1', ['tax', 'move']],
    ['conquer-asks', 'p2', ['conquer']],
    ['guild-merchant-trade-watched', 'p1', ['guild']]
] as const) {
    scenario(
        `R-X.1 nothing another seat picks and takes back changes a watcher's page: ${kinds.join(' and ')}`,
        fixture,
        async (table) => {
            if (kinds.length > 1) {
                await table.page.evaluate(() =>
                    window.feudumFixture.host.edit((state) => {
                        state.getPlayerState('p1').pouch = 'sulfur'
                    })
                )
            }
            await table.showSeat('p3')
            await table.boardAtRest()
            const before = await drawnTable(table)
            expect(await changedWhileDrafting(table, playerId, kinds)).toEqual([])
            expect((await drawnTable(table)) === before, 'the page is as it was').toBe(true)
        },
        ['desk', 'phone']
    )
}

scenario(
    "R-X.1, R-3.15 nor do Repeat, the round's cards lit for it and those picked for it to replay",
    'cards-repeat',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const before = await drawnTable(table)
        expect(await changedWhileDrafting(table, 'p1', ['repeat'], ['explore', 'move'])).toEqual([])
        expect((await drawnTable(table)) === before, 'the page is as it was').toBe(true)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    "R-X.1, R-3.15.2 Déjà Vu's deal comes to another seat's page as Repeat with its Explore, no writ named and none lying over the map",
    'cards-repeat',
    async (table) => {
        await table.showSeat('p3')
        const drawn = await table.page.evaluate(async () => {
            const own = await window.feudumFixture.host.openSeat('p1')
            await own.playFromHand('repeat')
            await own.replayFromHand('explore')
            await own.payDejaVu()
            return window.feudumFixture.host.state.players.flatMap(
                (player) => (player.playerId === 'p1' && player.writsDrawn) || []
            )
        })
        await expectWatchedCard(table, 'repeat', 'p1')
        await expectWatchedCard(table, 'explore', 'p1')
        expect(drawn.length).toBeGreaterThan(0)
        await expect(table.page.locator('[data-writ-offer], [data-writs-veil]')).toHaveCount(0)
        const page = await drawnTable(table)
        expect(drawn.filter((writId) => page.includes(`"${writId}"`))).toEqual([])
    },
    ['desk', 'phone', 'sideways']
)

/** R-3.14.1 */
function expectDefendSeen(frames: readonly WatchedFrame[], { sideways }: { sideways: boolean }) {
    const held = changesOf(frames)
    expect(held.slice(-3)).toEqual(['p1: defend', 'p1: defend dark', 'empty'])
    const dark = frames.filter(({ cards }) => cards.includes('defend dark'))
    expect(dark[dark.length - 1].at - dark[0].at, 'the table rests half a second').toBeGreaterThan(
        400
    )
    expect(new Set(frames.map(({ buttons }) => buttons)), 'no chip').toEqual(new Set([0]))
    expect(new Set(frames.map(({ across }) => Math.round(across * 10))).size, 'its size').toBe(1)
    const places = new Set(frames.map(({ place }) => place))
    if (sideways) {
        expect(places.size, 'the view’s foot alone, once').toBeLessThanOrEqual(2)
    } else {
        expect(places.size, 'the map never moves').toBe(1)
    }
}

for (const seat of ['p1', 'p2', 'p3'] as const) {
    scenario(
        `R-3.14.1 Contract, Playing a card: a Defend played in turn stands from its send to the end of its rest, with no chip, and the map keeps its size: on the page of ${seat}`,
        'cards-defend',
        async (table) => {
            const sideways =
                (await table.page.locator('.feudum-table').getAttribute('data-phone')) ===
                'sideways'
            if (seat !== 'p1') {
                await table.showSeat(seat)
            }
            await table.boardAtRest()
            await expect(table.lit()).toHaveCount(0)
            expect(await table.mapDims()).toBe(false)
            const frames = await framesOf(table, () =>
                seat === 'p1'
                    ? table.playCard('Defend')
                    : table.another('p1', { type: ActionType.PlayDefend })
            )
            expectDefendSeen(frames, { sideways })
            const undo = table.page.getByRole('button', { name: 'Undo', exact: true })
            await expect(undo).toHaveCount(seat === 'p1' ? 1 : 0)
        },
        [...EverySize, 'tablet', 'slim']
    )
}

scenario(
    'R-X.1 on one screen for all seats the asked seat never sees the card the attacker holds for after',
    'conquer-asks',
    async (table) => {
        await table.page.evaluate(async () => {
            const { host, showAll } = window.feudumFixture
            host.edit((state) => {
                state.getPlayerState('p2').pouch = 'sulfur'
            })
            await showAll()
            const { feudumSession: session } = window
            session.pressTwoCards()
            await session.playFromHand('conquer')
            await session.playFromHand('tax')
        })
        await table.settled()
        await expect(slot(table).locator('[data-played-card]')).toHaveCount(2)
        await table.pressPick('pawn:p1:1')
        await table.press(table.page.locator('[data-fight-send] [role=button]'))
        await table.boardAtRest()
        await expect(table.page.locator('[data-hand-mode="answering"]')).toHaveAttribute(
            'data-hand-of',
            'p1'
        )
        await expect(slot(table)).toHaveCount(0)
        const theirs = table.page.locator('[data-seat-column] [data-seat-panel="p2"]')
        await expect(theirs.locator('[data-seat-card="conquer"]')).toHaveCount(1)
        await expect(theirs.locator('[data-seat-card="tax"]')).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-3.14.1 a Conquer that asks stands for the watcher, and for the asked seat once it has answered',
    'conquer-asks',
    async (table) => {
        await table.showSeat('p3')
        const frames = await framesOf(table, () => table.another('p2', Attack))
        expect(changesOf(frames)).toEqual(['empty', 'p2: conquer'])
        await expectWatchedCard(table, 'conquer', 'p2')

        await table.showSeat('p1')
        await expect(slot(table)).toHaveCount(0)
        await expect(table.page.locator('[data-hand-mode="answering"]')).toHaveCount(1)
        await table.press(table.page.locator('[data-answer-chip] [data-chip-press]'))
        await expectWatchedCard(table, 'conquer', 'p2')

        await table.showSeat('p3')
        await expectWatchedCard(table, 'conquer', 'p2')
        const over = await framesOf(table, () =>
            table.another('p2', {
                type: ActionType.CommitAttack,
                saltpeter: 0,
                weapons: [],
                revealsInfo: true
            })
        )
        expect(changesOf(over)).toEqual(['p2: conquer', 'p2: conquer dark', 'empty'])
        expect(new Set(over.map(({ buttons }) => buttons))).toEqual(new Set([0]))
    },
    ['desk', 'phone']
)

scenario(
    'R-3.7 a Move stands from its send until its turn passes',
    'undo-two-cards',
    async (table) => {
        await table.showSeat('p3')
        const frames = await framesOf(table, () =>
            table.another('p1', {
                type: ActionType.Move,
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                        to: 'space.forest.3',
                        medium: 'road'
                    }
                ]
            })
        )
        expect(changesOf(frames)).toEqual(['empty', 'p1: move', 'p1: move dark', 'empty'])
        await expectRingedThroughout(table, frames, 'p1')
        expect(new Set(frames.map(({ place }) => place)).size, 'the table never moves').toBe(1)
    },
    ['desk', 'phone']
)

scenario(
    'R-3.3 two cards with sulfur: the first dark, the second beside it',
    'undo-two-cards',
    async (table) => {
        await table.showSeat('p3')
        const first = await framesOf(table, () =>
            table.another('p1', { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true })
        )
        expect(changesOf(first)).toEqual(['empty', 'p1: tax', 'p1: tax dark'])
        await expectRingedThroughout(table, first, 'p1')
        const second = await framesOf(table, () =>
            table.another('p1', { type: ActionType.ForfeitCard, kind: 'move' })
        )
        expect(changesOf(second)).toEqual([
            'p1: tax dark',
            'p1: tax dark, move',
            'p1: tax dark, move dark',
            'empty'
        ])
        await expectRingedThroughout(table, second, 'p1')
    },
    ['desk', 'phone']
)

scenario(
    'R-3.15, R-4.4.1 a page loaded while a Repeat’s writs are kept shows it with the Explore it replays',
    'repeat-deja-vu-dealt',
    async (table) => {
        await table.showSeat('p3')
        await expectWatchedCard(table, 'repeat', 'p1')
        await expectWatchedCard(table, 'explore', 'p1')
        await expect(slot(table).locator('[data-played-card]')).toHaveCount(2)
        await expect(slot(table).locator('[data-writ-backs]')).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

/** Ana answers with Defend, and Bram commits nothing more. */
const Answer = { type: ActionType.AnswerAttack, flipDefend: true, revealsInfo: true } as const
const Commit = {
    type: ActionType.CommitAttack,
    saltpeter: 0,
    weapons: [],
    revealsInfo: true
} as const

scenario(
    "R-3.14.1 the attacker's own card stays lit in gold, with no chips, from the send through the answer and the commit until the attack is over",
    'conquer-asks',
    async (table) => {
        const gold = await colourOf(table, 'var(--feudum-accent)')
        const goldIn = (frames: readonly WatchedFrame[]) =>
            new Set(
                frames.flatMap(({ shadow }) =>
                    shadow === undefined ? [] : [shadow.includes(`${gold} 0px 0px 0px 2px`)]
                )
            )
        const sent = await framesOf(table, () => table.another('p2', Attack))
        expect(changesOf(sent).at(-1)).toBe('p2: conquer')
        const answered = await framesOf(table, () => table.another('p1', Answer))
        expect(changesOf(answered)).toEqual(['p2: conquer'])
        const over = await framesOf(table, () => table.another('p2', Commit))
        expect(changesOf(over)).toEqual(['p2: conquer', 'p2: conquer dark', 'empty'])
        for (const frames of [sent, answered, over]) {
            expect(goldIn(frames)).toEqual(new Set([true]))
            expect(new Set(frames.map(({ buttons }) => buttons))).toEqual(new Set([0]))
        }
    },
    ['desk', 'phone']
)

scenario(
    "R-4.8 a watched fight's rings stand in every frame from the send to the result, and go with it or with an Undo",
    'conquer-asks',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const ringsIn = (frames: readonly WatchedFrame[]) =>
            frames.map(({ rings }) => rings).filter((rings, at, all) => rings !== all[at - 1])
        const Ringed = 4
        // R-X.2 Bram sends from his own screen, open beside the one shown, so he can take it back.
        const attacker = await table.page.evaluateHandle(() =>
            window.feudumFixture.host.openSeat('p2')
        )
        const sent = await framesOf(table, () =>
            attacker.evaluate(async (session) => {
                await session.playFromHand('conquer')
                await session.pressTurnTarget('pawn:p1:1')
                await session.sendFight()
            })
        )
        expect(ringsIn(sent)).toEqual([0, Ringed])
        const taken = await framesOf(table, () => attacker.evaluate((session) => session.undo()))
        expect(ringsIn(taken)).toEqual([Ringed, 0])
        await table.another('p2', Attack)
        const answered = await framesOf(table, () => table.another('p1', Answer))
        expect(answered.length).toBeGreaterThan(5)
        expect(ringsIn(answered)).toEqual([Ringed])
        const over = await framesOf(table, () => table.another('p2', Commit))
        expect(ringsIn(over)).toEqual([Ringed, 0])
        expect(over.at(-1)?.rings).toBe(0)
    },
    ['desk', 'phone']
)

scenario(
    "R-4.8 a watched fight's attackers are ringed in the attacker's colour and the asked piece in its own, with no gold",
    'conquer-asked-defend',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const fills = { p1: await fillOf(table, 'p1'), p2: await fillOf(table, 'p2') }
        const ringed = table.page.locator('[data-board-surface] [data-pick-role="being-decided"]')
        const rings = await ringed.evaluateAll((picks) =>
            picks.map((pick) => ({
                target: pick.getAttribute('data-pick') ?? '',
                strokes: [...pick.querySelectorAll('rect[stroke], circle[stroke]')]
                    .map((ring) => ring.getAttribute('stroke') ?? '')
                    .filter((stroke) => stroke !== 'none' && !stroke.includes('halo'))
            }))
        )
        expect(rings.length).toBeGreaterThan(2)
        for (const { target, strokes } of rings) {
            expect(strokes, target).toEqual([target.includes(':p1:') ? fills.p1 : fills.p2])
        }
        expect(rings.filter(({ target }) => target.includes(':p1:'))).toHaveLength(1)
        expect(await table.mapDims()).toBe(false)
        await expect(
            table.page.locator('[data-board-surface] [stroke="var(--feudum-accent)"]')
        ).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    "the table keeps its scale and place while another seat plays, from the viewer's own turn and to it",
    'guild-merchant-trade-watched',
    async (table) => {
        const hold = await table.page.locator('.feudum-table').getAttribute('data-phone')
        // On a board drawn in code the goods traded lie past this view's edge, so the map slides to
        // them.
        test.skip(!boardsPrinted() && hold === 'sideways', NoPrint)
        const empty = await mapPlace(table)
        await expect(slot(table)).toHaveCount(0)
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        expect(changesOf(frames)).toEqual(['empty', 'p1: guild', 'p1: guild dark', 'empty'])
        await expect(table.page.locator('[data-hand-mode="playing"]')).toHaveCount(1)
        const own = await mapPlace(table)
        expect(empty.scale).toBeCloseTo(own.scale, 3)
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(empty.table[side] - own.table[side]), `table ${side}`).toBeLessThan(1)
        }
        const sideways = hold === 'sideways'
        for (const side of ['x', 'y', 'width'] as const) {
            expect(Math.abs(empty.view[side] - own.view[side]), `view ${side}`).toBeLessThan(1)
        }
        if (sideways) {
            const hand = await table.page.locator('.hand-place').boundingBox()
            const foot = (hand?.y ?? 0) + (hand?.height ?? 0)
            expect(hand?.height).toBeGreaterThan(60)
            expect(Math.abs(empty.view.y + empty.view.height - foot)).toBeLessThan(1)
        } else {
            expect(Math.abs(empty.view.height - own.view.height)).toBeLessThan(1)
            expect(new Set(frames.map(({ place }) => place)).size, 'the table never moves').toBe(1)
        }
        await table.another('p2', { type: ActionType.ForfeitCard, kind: 'tax' })
        const after = await mapPlace(table)
        expect(after.scale).toBeCloseTo(own.scale, 3)
        expect(Math.abs(after.table.y - own.table.y)).toBeLessThan(1)
    },
    [...EverySize, 'tablet', 'slim']
)

interface TradeFrame {
    readonly playing: boolean
    readonly iron: number
    readonly shillings: number
    readonly copies: readonly {
        readonly id: string
        readonly face: string
        readonly x: number
        readonly y: number
    }[]
}

async function tradeFrames(
    table: ScenarioTable,
    panelOf: string,
    during: () => Promise<void>
): Promise<readonly TradeFrame[]> {
    await table.page.evaluate((playerId) => {
        const frames: TradeFrame[] = []
        const watch = { frames, running: true }
        Object.assign(window, { feudumTrade: watch })
        const panel = document.querySelector(`[data-seat-column] [data-seat-panel="${playerId}"]`)
        const count = (selector: string) =>
            Number(panel?.querySelector(selector)?.textContent?.replace(/\D/g, ''))
        const sample = () => {
            if (!watch.running) {
                return
            }
            frames.push({
                playing: window.feudumSession.updatingVisibleState,
                iron: count('[data-supply-good="iron"]'),
                shillings: count('[data-supply-shillings]'),
                copies: [...document.querySelectorAll<HTMLElement>('[data-flight]')]
                    .filter((copy) => getComputedStyle(copy).visibility === 'visible')
                    .map((copy) => {
                        const { x, y, width, height } = copy.getBoundingClientRect()
                        return {
                            id: copy.dataset.flight ?? '',
                            face: copy.dataset.flightRow ?? '',
                            x: x + width / 2,
                            y: y + height / 2
                        }
                    })
            })
            requestAnimationFrame(sample)
        }
        sample()
    }, panelOf)
    await during()
    return table.page.evaluate(() => {
        const watch: { frames: TradeFrame[]; running: boolean } = Reflect.get(window, 'feudumTrade')
        watch.running = false
        return watch.frames
    })
}

const lastFlying = (frames: readonly TradeFrame[], row: string): number =>
    frames.findLastIndex(({ copies }) => copies.some(({ face }) => face === row))

scenario(
    "R-4.6.3 a watched trade plays out: each good and coin flies between the boards and the seat's panel, whose counts change as they land",
    'guild-merchant-trade-watched',
    async (table) => {
        await table.boardAtRest()
        const frames = await tradeFrames(table, 'p1', () => table.another('p1', TradeTwoIron))
        const first = frames[0]
        const last = frames[frames.length - 1]
        expect(last.iron - first.iron).toBe(2)
        expect(first.shillings - last.shillings).toBe(1)
        const flown = new Map<string, { face: string; path: { x: number; y: number }[] }>()
        for (const { copies } of frames) {
            for (const { id, face, x, y } of copies) {
                const seen = flown.get(id) ?? { face, path: [] }
                seen.path.push({ x, y })
                flown.set(id, seen)
            }
        }
        const ofRow = (row: string) => [...flown.values()].filter(({ face }) => face === row)
        expect(ofRow('goods')).toHaveLength(2)
        // R-4.6.3 Of its two shillings one comes back to the seat, which works in the guild itself.
        expect(ofRow('shillings')).toHaveLength(2)
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        // In px: a panel out of sight is reached just past the screen's edge.
        const Edge = 40
        for (const { face, path } of flown.values()) {
            for (const { x, y } of [path[0], path[path.length - 1]]) {
                expect(x, face).toBeGreaterThan(-Edge)
                expect(x, face).toBeLessThan(width + Edge)
                expect(y, face).toBeGreaterThan(-Edge)
                expect(y, face).toBeLessThan(height + Edge)
            }
            const reach = Math.max(
                ...path.map(({ x, y }) => Math.hypot(x - path[0].x, y - path[0].y))
            )
            expect(reach, `${face} crosses the screen`).toBeGreaterThan(60)
        }
        const landed = frames.find(({ iron }) => iron === last.iron)
        expect(landed?.playing, 'the goods count as they land').toBe(true)
        const countsAt = frames.findIndex(({ iron }) => iron === last.iron)
        expect(Math.abs(countsAt - lastFlying(frames, 'goods')), 'in frames').toBeLessThan(3)
        const spent = frames.find(({ shillings }) => shillings === last.shillings)
        expect(spent?.playing, 'the coins count as they leave').toBe(true)
    },
    ['desk', 'phone']
)

scenario(
    "a watcher's own writs beside the empty place, and beside another seat's card, move nothing",
    'guild-merchant-trade-watched-writ',
    async (table) => {
        await expect(table.page.locator('[data-mat-of="p2"]')).toBeVisible()
        const empty = await mapPlace(table)
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        const own = await mapPlace(table)
        expect(empty.scale).toBeCloseTo(own.scale, 3)
        expect(Math.abs(empty.view.height - own.view.height)).toBeLessThan(1)
        expect(new Set(frames.map(({ place }) => place)).size, 'the table never moves').toBe(1)
        const flat = frames.flatMap(({ turn, writs }) => (turn === 'p1' ? writs : []))
        expect(new Set(flat).size, 'nor do the writs lying flat').toBeLessThan(2)
    },
    ['desk', 'tablet', 'slim', 'phone', 'upright']
)

scenario(
    "R-3.3 a watcher's opened writs fold as another seat plays its card, so the card is seen",
    'guild-merchant-trade-watched-writ',
    async (table) => {
        await table.press(foldedWrits(table))
        await expect(table.page.locator('[data-writs-open]')).toBeVisible()
        await table.boardAtRest()
        const open = await mapPlace(table)
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        expect(changesOf(frames)).toEqual(['empty', 'p1: guild', 'p1: guild dark', 'empty'])
        await expect(table.page.locator('[data-writs-open]')).toHaveCount(0)
        expect(open.scale).toBeCloseTo((await mapPlace(table)).scale, 3)
    },
    ['phone', 'upright', 'sideways']
)

scenario(
    'R-4.6.3 a spectator sees the card stand and the table keep its place through a turn',
    'guild-merchant-trade-watched',
    async (table) => {
        await table.showSeat('spectator')
        await table.boardAtRest()
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        expect(changesOf(frames)).toEqual(['empty', 'p1: guild', 'p1: guild dark', 'empty'])
        expect(new Set(frames.map(({ place }) => place)).size, 'the table never moves').toBe(1)
        await expect(table.page.locator('[data-seat-column] [data-seat-panel="p1"]')).toBeAttached()
    },
    ['desk', 'phone']
)

scenario(
    'R-4.6.3 with reduced motion a watched trade is told at once, and the turn rests no longer for it',
    'guild-merchant-trade-watched',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await timeChanges(table)
        await table.another('p1', TradeTwoIron)
        await table.boardAtRest()
        const [trade] = await lengthsOf(table)
        expect(trade?.action).toBe(ActionType.GuildAction)
        expect(trade?.seconds).toBeLessThan(0.05)
    },
    ['desk']
)

scenario(
    "R-4.6.3 the acting seat sees what it pays another land at that seat's panel, which counts then",
    'guild-merchant-trade-members',
    async (table) => {
        await table.boardAtRest()
        const paid = await tradeFrames(table, 'p1', () => table.another('p3', TradeTwoIron))
        const before = paid[0].shillings
        const after = paid[paid.length - 1].shillings
        expect(after).toBeGreaterThan(before)
        const countsAt = paid.findIndex(({ shillings }) => shillings === after)
        expect(paid[countsAt].playing, 'it counts before the State shows').toBe(true)
        expect(lastFlying(paid, 'shillings')).toBeGreaterThan(0)
        expect(countsAt).toBeLessThan(lastFlying(paid, 'shillings') + 3)
        expect(new Set(paid.slice(0, countsAt).map(({ shillings }) => shillings))).toEqual(
            new Set([before])
        )
    },
    ['desk', 'phone']
)

scenario(
    "a desk's full screen keeps the table's scale and place on a watched turn as on the viewer's own",
    'guild-merchant-trade-watched',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await expect(table.page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
        const watched = await mapPlace(table)
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        await expect(table.page.locator('[data-hand-mode="playing"]')).toHaveCount(1)
        await table.boardAtRest()
        const own = await mapPlace(table)
        expect(watched.scale).toBeCloseTo(own.scale, 3)
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(watched.table[side] - own.table[side]), side).toBeLessThan(1)
        }
        for (const { across } of frames) {
            expect(Math.abs(across - own.table.width), 'as the turn passes').toBeLessThan(1)
        }
    },
    ['desk']
)

scenario(
    'held sideways a watcher’s folded writ keeps its row, and the table its scale, through a turn',
    'guild-merchant-trade-watched-writ',
    async (table) => {
        const mat = table.page.locator('[data-mat-of="p2"]')
        await expect(mat).toBeVisible()
        const watched = await mapPlace(table)
        const matAt = await mat.boundingBox()
        const height = table.page.viewportSize()?.height ?? 0
        expect((matAt?.y ?? 0) + (matAt?.height ?? 0)).toBeLessThanOrEqual(height)
        expect(matAt?.y ?? 0).toBeGreaterThan(watched.view.y + watched.view.height - 1)
        const frames = await framesOf(table, () => table.another('p1', TradeTwoIron))
        expect(changesOf(frames)).toEqual(['empty', 'p1: guild', 'p1: guild dark', 'empty'])
        await expect(mat).toBeVisible()
        expect(watched.scale).toBeCloseTo((await mapPlace(table)).scale, 3)
    },
    ['sideways', 'narrow']
)

scenario(
    'in full screen held sideways a watched card stands over the foot of the view, and the table does not move',
    'conquer-asks',
    async (table) => {
        await table.showSeat('p3')
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await expect(table.page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
        const sent = await framesOf(table, () => table.another('p2', Attack))
        expect(changesOf(sent)).toEqual(['empty', 'p2: conquer'])
        const answered = await framesOf(table, () => table.another('p1', Answer))
        expect(changesOf(answered)).toEqual(['p2: conquer'])
        expect(new Set([...sent, ...answered].map(({ place }) => place)).size).toBe(1)
        const card = await boxOf(table.page.locator('[data-played-card="conquer"]'))
        const height = table.page.viewportSize()?.height ?? 0
        expect(card.y + card.height).toBeLessThanOrEqual(height + 1)
    },
    ['sideways', 'narrow']
)

scenario(
    "R-4.8, R-4.12 a watched fight with the round's last card right behind it: its rings are gone before the dawn's rings come, and so is the card, the view whole until its scores",
    'conquer-then-dawn',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        const [empty] = await framesOf(table, () => table.boardAtRest())
        await table.another('p2', Attack)
        const frames = await framesOf(table, async () => {
            await table.page.evaluate(
                async (actions) => {
                    for (const action of actions) {
                        await window.feudumFixture.host.send('p2', action)
                    }
                },
                [
                    Commit,
                    { type: ActionType.PlaceDisc, place: false },
                    { type: ActionType.ForfeitCard, kind: 'tax' }
                ] as const
            )
            await table.settled()
            await expect(table.page.locator('[data-step-ring]')).toHaveCount(0)
        })
        const ringed = frames.map(({ rings }) => rings > 0)
        const dawns = frames.map(({ dawnRings }) => dawnRings > 0)
        expect(ringed[0], 'the fight is ringed until its result').toBe(true)
        expect(dawns.indexOf(true), 'the dawn draws its rings').toBeGreaterThan(0)
        expect(ringed.lastIndexOf(true)).toBeLessThan(dawns.indexOf(true))
        const viewOf = ({ place }: WatchedFrame) => place.split(' / ')[0]
        const dawn = frames.filter(({ dawn: shown }) => shown)
        expect(dawn.flatMap(({ cards }) => cards)).toEqual([])
        const steps = dawn.filter(({ dawn: shown, turn }) => shown === 'steps' && turn === 'p2')
        expect(new Set(steps.map(viewOf))).toEqual(new Set([viewOf(empty)]))
    },
    ['desk', 'phone', 'sideways']
)
