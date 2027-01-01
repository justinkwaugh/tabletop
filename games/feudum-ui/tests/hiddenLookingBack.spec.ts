import { applyPatchImmutable, assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    beadValue,
    chickenBeads,
    type FeudumGameState,
    MachineState,
    RoyalWrits,
    type SealId,
    type WritId
} from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect } from './errorWatch.js'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/**
 * R-3.1, R-4.4.4, R-5-H1, docs/hidden-information.md: against the whole table as the host had it
 * then.
 */

const Names: Readonly<Record<string, string>> = Object.fromEntries(
    RoyalWrits.map(({ id }) => [id, writName(id)])
)

/** They move a writ, a seal or a hand no one else may see. */
const Hiding: readonly string[] = [
    ActionType.FinaliseHand,
    ActionType.Explore,
    ActionType.KeepWrits,
    ActionType.DiscardWrit,
    ActionType.PlayMandate,
    ActionType.GuildAction,
    ActionType.ScoreGame
]

/** Their record tells its own seat more than the others. */
const ShutAway: readonly string[] = [
    ActionType.FinaliseHand,
    ActionType.Explore,
    ActionType.KeepWrits,
    ActionType.DiscardWrit
]

const Watcher = 'spectator'

interface Look {
    readonly how: 'step' | 'entry' | 'replay' | 'undo'
    readonly at: number
    readonly table: readonly string[]
    readonly list: readonly string[]
    readonly held: readonly string[]
    /** Each as its place and its bead's value: `board +3`. */
    readonly beads: readonly string[]
    readonly hands: readonly string[]
}

/** R-4.4.4, R-5-H1 */
function secretsOf(state: FeudumGameState, viewerId: string): ReadonlySet<string> {
    const { vault, players, publicDeckWrits } = state
    const own = players.find(({ playerId }) => playerId === viewerId)
    const known = new Set(
        [...publicDeckWrits, ...(own?.deckKnowledge ?? [])].map(({ writId }) => writId)
    )
    const writs: WritId[] = [
        ...vault.writDeck.map(({ writId }) => writId),
        ...players
            .filter((player) => player !== own)
            .flatMap(({ writs, writsDrawn }) => [...(writs ?? []), ...(writsDrawn ?? [])])
    ].filter((writId) => !known.has(writId))
    return new Set([
        ...writs,
        ...vault.sealPile,
        ...Object.values(vault.scrollSeals),
        ...Object.values(vault.heldSeals).flat(),
        ...Object.values(vault.charterSeals).flat(),
        ...Object.values(vault.immunitySeals)
    ])
}

interface Bead {
    readonly place: string
    readonly sealId: SealId
}

/** R-5-H1 A guild's on the board, a seat's own. */
function beadsOf({ guilds, players }: FeudumGameState): readonly Bead[] {
    return [
        ...[...guilds.monk.rosary, ...chickenBeads(guilds.farmer)].map((sealId) => ({
            place: 'board',
            sealId
        })),
        ...players.flatMap(({ playerId, beads }) =>
            beads.map((sealId) => ({ place: playerId, sealId }))
        )
    ]
}

/** After each Action, and before the first at -1. */
class Secrets {
    private readonly after: ReadonlyMap<number, ReadonlySet<string>>
    private readonly faceUp: ReadonlyMap<number, readonly Bead[]>

    constructor(state: FeudumGameState, actions: readonly GameAction[], viewerId: string) {
        const after = new Map([[actions.length - 1, secretsOf(state, viewerId)]])
        const faceUp = new Map([[actions.length - 1, beadsOf(state)]])
        actions.reduceRight((table, { undoPatch }, index) => {
            assertExists(undoPatch, `Action ${index} can be walked back`)
            const before = applyPatchImmutable(table, undoPatch)
            after.set(index - 1, secretsOf(before, viewerId))
            faceUp.set(index - 1, beadsOf(before))
            return before
        }, state)
        this.after = after
        this.faceUp = faceUp
    }

    at(...steps: readonly number[]): ReadonlySet<string> {
        const [first, ...rest] = steps.flatMap((step) => this.after.get(step) ?? [])
        assertExists(first, `The game has a step ${steps.join()}`)
        return rest.reduce<ReadonlySet<string>>(
            (all, one) => new Set([...all].filter((id) => one.has(id))),
            first
        )
    }

    get always(): ReadonlySet<string> {
        return this.at(...this.after.keys())
    }

    during(look: Look): ReadonlySet<string> {
        return this.at(...stepsOf(look))
    }

    /** R-5-H1 */
    open(look: Look): string[] {
        const beads = stepsOf(look).flatMap((step) => this.faceUp.get(step) ?? [])
        return [
            ...new Map(beads.map((bead) => [`${bead.place} ${bead.sealId}`, bead])).values()
        ].map(({ place, sealId }) => `${place} +${beadValue(sealId)}`)
    }

    /** R-5-H1 */
    unopened(look: Look): string[] {
        const open = this.open(look)
        return look.beads.flatMap((bead) => {
            const found = open.indexOf(bead)
            if (found < 0) {
                return [`${look.how} ${look.at}: ${bead}`]
            }
            open.splice(found, 1)
            return []
        })
    }
}

/** A replay's frame may stand on either side of the step it tells. */
const stepsOf = ({ how, at }: Look): readonly number[] =>
    how === 'replay' ? [at - 1, at, at + 1] : [at]

async function readyToLook({ page }: ScenarioTable) {
    await page.evaluate((names) => {
        const patterns = Object.entries(names).map(([id, name]) => {
            const written = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            return [id, new RegExp(`${written}(?!\\d)`, 'i')] as const
        })
        const named = (text: string) => [
            ...new Set([
                ...(text.match(/\b(?:writ\.(?:mandate|charter)\.[a-z0-9-]+|seal\.\d+)/g) ?? []),
                ...patterns.filter(([, written]) => written.test(text)).map(([id]) => id)
            ])
        ]
        const { body } = document
        /** A bead is drawn by its value, so no seal's id tells of it. */
        const beads = (within: string, but: string) =>
            [...body.querySelectorAll(`${within} svg[aria-label^="bead +"]`)].flatMap((bead) => {
                if (bead.closest(but)) {
                    return []
                }
                const seat = bead.closest('[data-seat-panel]')?.getAttribute('data-seat-panel')
                return [`${seat ?? 'board'} ${bead.getAttribute('aria-label')?.slice(5)}`]
            })
        const markup = (selector: string) => body.querySelector(selector)?.outerHTML ?? ''
        const look = (how: Look['how']): Look => {
            const session = window.feudumSession
            const list = markup('[data-history-list]')
            const seats = (selector: string, attribute: string) =>
                [...body.querySelectorAll(selector)].map(
                    (card) => card.closest(`[${attribute}]`)?.getAttribute(attribute) ?? 'a hand'
                )
            const state = session.gameState.dehydrate()
            const { hotseat } = session.game
            return {
                how,
                at: session.currentAction?.index ?? session.actions.length - 1,
                table: named(body.outerHTML.replace(list, '').replace(markup('[data-moment]'), '')),
                list: named(list),
                held: hotseat ? [] : named(JSON.stringify(state)),
                beads: beads('body', '[data-history-list], [data-moment]'),
                hands: [
                    ...seats('[data-hand-card]', 'data-hand-of'),
                    ...seats('[data-seat-card]:not([data-card-played])', 'data-seat-panel'),
                    ...(hotseat
                        ? []
                        : state.players.flatMap(({ playerId, hand, committedPouch }) =>
                              hand || committedPouch ? [playerId] : []
                          ))
                ]
            }
        }
        const entry = (): Look => {
            const { game, moments } = window.feudumSession
            if (!moments.shown?.told || !body.querySelector('[data-moment-told]')) {
                throw new Error('An entry is open over the table')
            }
            return {
                how: 'entry',
                at: moments.shown.entry.jumpIndex,
                table: named(markup('[data-moment]')),
                list: [],
                held: game.hotseat ? [] : named(JSON.stringify(moments.shown.state.dehydrate())),
                beads: beads('[data-moment]', '[data-history-list]'),
                hands: []
            }
        }
        const records = () =>
            window.feudumSession.game.hotseat
                ? []
                : named(JSON.stringify([window.feudumSession.actions, window.feudumSession.game]))
        Object.assign(window, { feudumLook: { look, entry, records } })
    }, Names)
}

declare global {
    interface Window {
        feudumLook: {
            look(how: Look['how']): Look
            entry(): Look
            records(): readonly string[]
        }
    }
}

function stepsBack({ page }: ScenarioTable, steps: readonly number[]): Promise<Look[]> {
    return page.evaluate(async (steps) => {
        const { history } = window.feudumSession
        const seen: Look[] = []
        for (const step of steps) {
            await history.goToActionIndex(step, { exact: true })
            await window.feudumFixture.settled()
            await new Promise((done) => requestAnimationFrame(done))
            seen.push(window.feudumLook.look('step'))
        }
        history.goToEnd()
        await window.feudumFixture.settled()
        return seen
    }, steps)
}

/**
 * A replay holds on the step before its own, so two that follow a hand set or a writ drawn, kept or
 * put away.
 */
function entriesAndReplays({ page }: ScenarioTable, steps: readonly number[]): Promise<Look[]> {
    return page.evaluate(
        async ({ steps, hidden }) => {
            const session = window.feudumSession
            const { historyLog, moments, history } = session
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            const entries = historyLog.entries.flatMap((entry) =>
                'firstIndex' in entry &&
                steps.some((step) => step >= entry.firstIndex && step <= entry.lastIndex)
                    ? [entry]
                    : []
            )
            const seen: Look[] = []
            for (const entry of entries) {
                moments.open(entry, () => undefined)
                await frame()
                await frame()
                seen.push(window.feudumLook.entry(), window.feudumLook.look('step'))
                moments.close()
                await frame()
            }
            const after = historyLog.entries.flatMap((entry) =>
                'firstIndex' in entry &&
                entry.replays &&
                session.actions
                    .slice(Math.max(0, entry.firstIndex - 4), entry.lastIndex + 1)
                    .some(({ type }) => hidden.includes(type))
                    ? [entry]
                    : []
            )
            for (const { firstIndex, lastIndex } of after.slice(-2)) {
                const replay = history.replayRange(firstIndex, lastIndex, { holdMs: 150 })
                do {
                    await frame()
                    seen.push(window.feudumLook.look('replay'))
                } while (history.replaying)
                await replay
                await window.feudumFixture.settled()
            }
            return seen
        },
        { steps, hidden: ShutAway }
    )
}

const recordsOf = ({ page }: ScenarioTable) => page.evaluate(() => window.feudumLook.records())

const named = (found: readonly string[], secret: ReadonlySet<string>) =>
    found.filter((id) => secret.has(id))

const leaks = (
    looks: readonly Look[],
    viewerId: string,
    secret: {
        readonly during: (look: Look) => ReadonlySet<string>
        readonly always: ReadonlySet<string>
    }
) =>
    looks.flatMap((look) =>
        [
            ...named(look.table, secret.during(look)).map((id) => `table ${id}`),
            ...named(look.held, secret.during(look)).map((id) => `state ${id}`),
            ...named(look.list, secret.always).map((id) => `list ${id}`),
            ...look.hands.filter((of) => of !== viewerId).map((of) => `hand of ${of}`)
        ].map((what) => `${look.how} ${look.at}: ${what}`)
    )

const hostTable = ({ page }: ScenarioTable) =>
    page.evaluate(() => {
        const { state, actions, order } = window.feudumFixture.host
        return { state, actions, order: [...order] }
    })

function hidingSteps(actions: readonly GameAction[], each = 3): number[] {
    const steps = Hiding.flatMap((kind) =>
        actions.flatMap(({ type }, index) => (type === kind ? [index] : [])).slice(-each)
    )
    return [...new Set(steps.flatMap((step) => [step - 1, step]))].sort((a, b) => b - a)
}

for (const [game, looker] of [
    ['log-draw', 'another seat'],
    ['log-draw', 'a watcher'],
    ['log-whole-game', 'another seat'],
    ['log-whole-game', 'a watcher'],
    ['log-whole-game', 'one screen for all seats']
] as const) {
    scenario(
        `S57 R-3.1, R-4.4.4, R-5-H1 ${looker}, ${game}: no step back, entry or replay names or holds a hand, writ or seal it may not see`,
        game,
        async (table) => {
            const { page } = table
            const asked: string[] = []
            page.on('request', (request) => asked.push(request.url()))
            const { state, actions, order } = await hostTable(table)
            const viewerId =
                looker === 'another seat'
                    ? (order.find((id) => !state.activePlayerIds.includes(id)) ?? order[0])
                    : Watcher
            if (looker === 'another seat') {
                await table.showSeat(viewerId)
            } else {
                await page.evaluate(
                    (shared) =>
                        shared
                            ? window.feudumFixture.showAll()
                            : window.feudumFixture.showSpectator(),
                    looker === 'one screen for all seats'
                )
                await table.settled()
            }
            expect(state.machineState === MachineState.EndOfGame).toBe(game === 'log-whole-game')
            await readyToLook(table)
            const steps = hidingSteps(actions)
            const back = await stepsBack(table, steps)
            await table.press(page.getByRole('tab', { name: 'History' }))
            await wholeLog(page)
            const seen = [
                ...back,
                ...(await stepsBack(table, steps.slice(0, 8))),
                ...(await entriesAndReplays(table, steps))
            ]

            expect(back.map(({ at }) => at)).toEqual(steps)
            expect(seen.filter(({ how }) => how === 'entry').length).toBeGreaterThan(5)
            const replayed = seen.flatMap(({ how, at }) => (how === 'replay' ? [at] : []))
            expect(replayed.length).toBeGreaterThan(5)
            const secrets = new Secrets(state, actions, viewerId)
            expect(secrets.always.size).toBeGreaterThan(0)
            expect(seen.some(({ list }) => list.length > 0)).toBe(true)
            expect(leaks(seen, viewerId, secrets)).toEqual([])
            // On a shared screen, where the state holds every seal, this tells one drawn too soon.
            expect(seen.flatMap((look) => secrets.unopened(look))).toEqual([])
            const atRest = seen.filter(({ how }) => how !== 'replay')
            expect(atRest.map(({ beads }) => beads.length)).toEqual(
                atRest.map((look) => secrets.open(look).length)
            )
            expect(named(await recordsOf(table), secrets.always)).toEqual([])
            const pictures = [...secrets.always].filter((id) =>
                asked.some((url) => url.includes(`${id}.`))
            )
            expect(pictures).toEqual([])
            if (looker === 'one screen for all seats') {
                // R-X.2 The scores turned every sealed charter up, so nothing goes back over them.
                await expect(table.undo()).toHaveCount(0)
            }
        },
        ['desk', 'phone']
    )
}

const writsHeld = ({ players }: FeudumGameState, holder: string | undefined): readonly WritId[] =>
    players.flatMap(({ playerId, writs, writsDrawn }) =>
        playerId === holder ? [...(writs ?? []), ...(writsDrawn ?? [])] : []
    )

function framesOfUndo({ page }: ScenarioTable, index: number, by: 'its seat' | 'a vote') {
    return page.evaluate(
        async ([index, by]) => {
            const { host } = window.feudumFixture
            const seen = [window.feudumLook.look('undo')]
            let going = true
            const sample = () => {
                seen.push(window.feudumLook.look('undo'))
                if (going) {
                    requestAnimationFrame(sample)
                }
            }
            requestAnimationFrame(sample)
            await (by === 'a vote' ? host.voteBackTo(index) : host.takeBackFrom(index))
            await window.feudumFixture.settled()
            going = false
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
            return seen
        },
        [index, by] as const
    )
}

for (const looker of ['another seat', 'a watcher'] as const) {
    for (const [by, over] of [
        ['its seat', ActionType.DiscardWrit],
        ['a vote', ActionType.Explore]
    ] as const) {
        scenario(
            `S57 R-4.4.4, R-X.2 ${looker}: Undo by ${by} back over another seat's ${over} names no writ it moved, on any frame`,
            'log-turn',
            async (table) => {
                const { page } = table
                const before = await hostTable(table)
                const index = before.actions.findLastIndex(({ type }) => type === over)
                const actor = before.actions[index].playerId
                const viewerId =
                    looker === 'another seat'
                        ? (before.order.find((id) => id !== actor) ?? '')
                        : Watcher
                await (looker === 'another seat'
                    ? table.showSeat(viewerId)
                    : page.evaluate(() => window.feudumFixture.showSpectator()))
                await table.settled()
                await table.press(page.getByRole('tab', { name: 'History' }))
                await wholeLog(page)
                await readyToLook(table)
                const was = new Secrets(before.state, before.actions, viewerId)
                const looks = await framesOfUndo(table, index, by)
                const after = await hostTable(table)
                expect(after.actions).toHaveLength(index)
                expect(looks.length).toBeGreaterThan(3)
                const now = secretsOf(after.state, viewerId)
                const secret = new Set(
                    [...was.at(before.actions.length - 1)].filter((id) => now.has(id))
                )
                const had = writsHeld(before.state, actor)
                const has = writsHeld(after.state, actor)
                const moved = [
                    ...had.filter((id) => !has.includes(id)),
                    ...has.filter((id) => !had.includes(id))
                ]
                expect(moved.length).toBeGreaterThan(0)
                expect(named(moved, secret)).toEqual(moved)
                const { always } = was
                expect(leaks(looks, viewerId, { during: () => secret, always })).toEqual([])
                expect(named(await recordsOf(table), always)).toEqual([])
            }
        )
    }
}
