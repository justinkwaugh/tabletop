import {
    giveTile,
    ruleFarm,
    setBarn,
    setBeads,
    setCarts,
    setJourneyman,
    setMarket,
    setMaster,
    setPawns,
    setRowMarkers,
    setScrolls,
    setShillings,
    setVesselsForSale,
    StandingSpace
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    KnightRowIds,
    knightRows,
    WineBarrelCapacity,
    type GuildFunctionName,
    type GuildFunctionParams,
    type GuildId,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    type GuildArrange,
    type GuildSeats,
    type GuildTable,
    guildTable,
    seatRowIndex
} from '$lib/testing/guildTable.js'
import { linesOf } from '$lib/testing/actionPanelView.js'
import { countChanges } from '$lib/testing/countChanges.svelte.js'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { fillBarrel } from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { emptySpace, ruleTown } from '$lib/testing/turnTable.js'
import { guildTarget, spaceTarget, type BoardTarget } from './boardOffer.js'
import type { PanelChoice } from './cardFlows.js'
import { GuildStageOrder, type GuildDraftValues } from './guildDraft.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import {
    undo,
    allSentBy,
    grownOf,
    litPiece,
    openGuildFunction,
    pressChoice,
    pressGrown
} from '$lib/testing/sessionSteps.js'

// The boards are the printed ones here, whether or not their pictures are in the folder.
const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))
folder.files = everyAssetSupplied()

const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'
const R1C3 = 'guild.noble.scroll.r1c3'
const AllCarts = { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 }
const SecondSpace: SpaceId = 'space.desert.1'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function table(arrange: GuildArrange): Promise<GuildTable> {
    const turn = await guildTable(arrange)
    host = turn.host
    flushSync()
    return turn
}

function pickCard(session: FeudumGameSession): void {
    session.pressTurnCard('guild')
    flushSync()
}

async function pressTarget(session: FeudumGameSession, target: BoardTarget): Promise<void> {
    await session.pressTurnTarget(target)
    flushSync()
    await settled(session)
}

async function pressItem(session: FeudumGameSession, id: string): Promise<void> {
    const piece = session.guild.grown?.pair?.boards
        .flatMap(({ pieces }) => pieces)
        .find((one) => one.id === id && one.press)
    assertExists(piece?.press, `No lit ${id} on the grown boards`)
    await pressGrown(session, piece.press)
}

function popupRow(session: FeudumGameSession, label: RegExp): PanelChoice {
    const rows = session.guildPanel?.popup?.choices
    assertExists(rows, `No popup for ${String(label)}`)
    const row = rows.find((choice) => label.test(choice.label))
    assertExists(row, `No popup row ${String(label)} in ${rows.map((c) => c.label).join()}`)
    return row
}

async function openFunction(
    session: FeudumGameSession,
    guildId: GuildId,
    fn: GuildFunctionName
): Promise<void> {
    await openGuildFunction(session, guildId, fn)
}

type BenchPress = { readonly item: string } | { readonly map: 'first' } | { readonly popup: RegExp }

async function pressAll(session: FeudumGameSession, presses: readonly BenchPress[]): Promise<void> {
    for (const press of presses) {
        if ('item' in press) {
            await pressItem(session, press.item)
        } else if ('popup' in press) {
            await pressChoice(session, popupRow(session, press.popup))
        } else {
            await pressTarget(session, firstLit(session))
        }
    }
}

function firstLit(session: FeudumGameSession): BoardTarget {
    const target = session.guild.pick?.targets.at(0)?.target
    assertExists(target, 'The map offers a pick')
    return target
}

interface Family {
    readonly guildId: GuildId
    readonly fn: GuildFunctionName
    readonly arrange: (state: HydratedFeudumGameState, seats: GuildSeats) => void
    readonly presses: readonly BenchPress[]
    readonly params: GuildFunctionParams
    readonly sends?: true
}

const good = (kind: string): BenchPress => ({ item: `good:${kind}` })
const scroll = (spaceId: string): BenchPress => ({ item: `scroll:${spaceId}` })
const row = (index: number): BenchPress => ({ item: `row:${KnightRowIds[index]}` })

/** R-4.6 */
const Families: readonly Family[] = [
    {
        guildId: 'farmer',
        fn: 'trade',
        arrange: (state, { seat }) => {
            ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 })
            ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 })
        },
        presses: [{ map: 'first' }, { popup: /^2 shillings/ }],
        params: { takeFood: 0 },
        sends: true
    },
    {
        guildId: 'farmer',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'farmer', other)
            setBeads(state, { rosary: [5, 2], chickens: [3] })
        },
        presses: [{ item: 'beads' }],
        params: {},
        sends: true
    },
    {
        guildId: 'farmer',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'farmer')
            setBarn(state, { iron: 2 })
        },
        presses: [good('iron'), good('iron')],
        params: { goods: ['iron', 'iron'] },
        sends: true
    },
    {
        guildId: 'merchant',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2 })
        },
        presses: [good('iron'), good('iron')],
        params: { goods: ['iron', 'iron'] }
    },
    {
        guildId: 'merchant',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, { wood: 2 })
        },
        presses: [good('wood'), good('wood')],
        params: { goods: ['wood', 'wood'] },
        sends: true
    },
    {
        guildId: 'alchemist',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'alchemist', other)
            setMarket(state, { wood: 2 })
        },
        presses: [good('wood'), good('wood')],
        params: { goods: ['wood', 'wood'] }
    },
    {
        guildId: 'alchemist',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'alchemist')
            setCarts(state, AllCarts)
        },
        presses: [{ item: 'invention:ship' }, { item: 'invention:submersible' }],
        params: { inventions: ['ship', 'submersible'] }
    },
    {
        guildId: 'knight',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'knight', other)
            setCarts(state, AllCarts)
        },
        presses: [{ item: 'invention:ship' }],
        params: { inventions: ['ship'] },
        sends: true
    },
    {
        guildId: 'knight',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'knight')
            setRowMarkers(state, [1, 1, 1])
        },
        presses: [row(0), scroll(R1C1)],
        params: { knightRows: ['knight-row-1'], scrollSpaces: [R1C1] }
    },
    {
        guildId: 'noble',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'noble', other)
            setRowMarkers(state, [1, 1])
        },
        presses: [row(0), scroll(R1C1), row(1), scroll(R1C2)],
        params: { knightRows: ['knight-row-1', 'knight-row-2'], scrollSpaces: [R1C1, R1C2] },
        sends: true
    },
    {
        guildId: 'noble',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'noble')
            setScrolls(state, [R1C1, R1C2])
        },
        presses: [scroll(R1C1), scroll(R1C2)],
        params: { scrollSpaces: [R1C1, R1C2] },
        sends: true
    },
    {
        guildId: 'monk',
        fn: 'pull',
        arrange: (state, { seat, other }) => {
            setJourneyman(state, seat, 'monk', other)
            setScrolls(state, [R1C1, R1C2])
        },
        presses: [scroll(R1C2)],
        params: { scrollSpaces: [R1C2] },
        sends: true
    },
    {
        guildId: 'monk',
        fn: 'push',
        arrange: (state, { seat }) => {
            setMaster(state, seat, 'monk')
            setBeads(state, { rosary: [5, 2], chickens: [] })
            // A market trade open too, so the Monk is a pick, not the only guild lit.
            setMarket(state, { wood: 2 })
        },
        presses: [{ item: 'beads' }],
        params: {},
        sends: true
    }
]

const familyName = ({ guildId, fn }: Family) => `${guildId} ${fn}`

const stagingPresses = ({ presses, sends }: Family) => (sends ? presses.slice(0, -1) : presses)

async function atBench(family: Family) {
    const turn = await table(family.arrange)
    await openFunction(turn.session, family.guildId, family.fn)
    return turn
}

async function finish(turn: GuildTable): Promise<void> {
    if (allSentBy(turn).length === 0) {
        expect(turn.session.playedControls?.done).toBe('Done')
        await turn.session.pressPlayedDone()
        await settled(turn.session)
    }
}

describe.each(Families.map((family) => [familyName(family), family] as const))(
    'R-3.16, R-4.6 %s: the minimum tests',
    (_name, family) => {
        const { guildId, fn, presses, params } = family
        const firstPress = stagingPresses(family).slice(0, 1)

        it('1 setting a stage clears every later one', async () => {
            const turn = await atBench(family)
            const { session } = turn
            expect(session.guild.value('fn')).toBe(fn)
            await pressAll(session, firstPress)

            session.guild.set('guild', guildId)
            flushSync()
            expect(session.guild.entry('fn')?.source).not.toBe('manual')
            expect(session.guild.value('picks')).toBeUndefined()
            expect(session.guild.value('farm')).toBeUndefined()
            const stage =
                session.guild.value('fn') === undefined
                    ? 'grown'
                    : guildId === 'farmer' && fn === 'trade'
                      ? 'map'
                      : 'pair'
            expect(session.guildPanel?.stage).toBe(stage)
        })

        it('2 Undo with a manual stage pops the highest, and undoes no Action', async () => {
            const turn = await atBench(family)
            const { session } = turn
            await pressAll(session, firstPress)
            const pressed = session.guild.hasManual
            await undo(session)
            expect(session.guild.value('picks') ?? []).toEqual([])
            expect(session.guild.value('farm')).toBeUndefined()
            if (firstPress.length > 0) {
                expect(session.guild.value('fn')).toBe(fn)
            } else {
                expect(session.guild.entry('fn')?.source).not.toBe('manual')
            }
            expect(allSentBy(turn)).toEqual([])
            expect(session.turn.value('card')).toBe(pressed ? 'guild' : undefined)
        })

        it('3 Undo with only auto stages goes on past this draft', async () => {
            const turn = await table(family.arrange)
            const { session } = turn
            pickCard(session)
            session.guild.set('guild', guildId, 'auto')
            flushSync()
            expect(session.guild.hasManual).toBe(false)
            expect(session.guild.localSelection.undo()).toBe(false)

            await undo(session)
            expect(session.turn.value('card')).toBeUndefined()
            expect(session.guildPanel).toBeUndefined()
            expect(allSentBy(turn)).toEqual([])
        })

        it('4 a stage the order lacks throws', () => {
            const lacking = new StagedDraft<GuildDraftValues>(
                GuildStageOrder.filter((stage) => stage !== 'fn')
            )
            expect(() => {
                lacking.set('fn', fn)
            }).toThrow(/does not exist in stage order/)
        })

        it('5 the card pressed again ends the draft', async () => {
            const turn = await atBench(family)
            const { session } = turn
            await pressAll(session, firstPress)
            pickCard(session)
            expect(session.guild.selection).toEqual({})
            expect(session.guildPanel).toBeUndefined()
            expect(allSentBy(turn)).toEqual([])
        })

        it('sends what was staged, by the logic’s own check', async () => {
            const turn = await atBench(family)
            await pressAll(turn.session, presses)
            await finish(turn)
            const [sent] = allSentBy(turn)
            expect(sent).toMatchObject({
                type: ActionType.GuildAction,
                guildId,
                fn,
                params: expect.objectContaining(params)
            })
        })
    }
)

const Stacked = Families.filter(
    (family) =>
        stagingPresses(family).length >= 2 && family.presses.every((press) => 'item' in press)
)

describe.each(Stacked.map((family) => [familyName(family), family] as const))(
    'R-4.6.1 %s: the stacked picks',
    (_name, family) => {
        it('6 Undo pops the latest press and keeps the earlier', async () => {
            const { session } = await atBench(family)
            const pressed = stagingPresses(family)
            await pressAll(session, pressed)
            const staged = session.guild.value('picks') ?? []
            expect(staged).toHaveLength(pressed.length)
            await undo(session)
            expect(session.guild.value('picks')).toEqual(staged.slice(0, -1))
            expect(session.guild.value('fn')).toBe(family.fn)
        })

        it('7 a push clears every later stage, and Undo pops an open later stage first', async () => {
            const { session } = await atBench(family)
            await pressAll(session, family.presses.slice(0, 1))
            session.guild.set('count', 'rows')
            flushSync()
            const before = session.guild.value('picks')
            await undo(session)
            expect(session.guild.value('count')).toBeUndefined()
            expect(session.guild.value('picks')).toEqual(before)

            session.guild.set('count', 'rows')
            await pressAll(session, family.presses.slice(1, 2))
            expect(session.guild.entry('count')?.source).not.toBe('manual')
        })
    }
)

describe('R-X.2 8 the keep rule: the draft ends with the displayed state', () => {
    it('on a reconciliation, an Action sent elsewhere, and the seat’s own', async () => {
        const merchant = Families.find(({ guildId, fn }) => guildId === 'merchant' && fn === 'pull')
        assertExists(merchant, 'The table holds a Merchant pull')
        const turn = await table((state, seats) => {
            merchant.arrange(state, seats)
            giveTile(state, seats.seat)
            giveTile(state, seats.seat)
        })
        const { session, seat, host: tableHost } = turn
        const stage = async () => {
            expect(session.guild.selection).toEqual({})
            await openFunction(session, 'merchant', 'pull')
            await pressAll(session, merchant.presses.slice(0, 1))
            expect(session.guild.value('picks')).toHaveLength(1)
        }
        const spend = () => ({
            type: ActionType.SpendRegionTile,
            tileId: session.gameState.getPlayerState(seat).regionTiles[0],
            good: 'food'
        })

        await stage()
        tableHost.sendUnheard(seat, spend())
        await tableHost.reconcile(seat)
        await settled(session)
        expect(session.guild.selection).toEqual({})

        await stage()
        await tableHost.send(seat, spend())
        await settled(session)
        expect(session.guild.selection).toEqual({})

        await stage()
        await session.forfeitTurnCard()
        await settled(session)
        expect(session.guild.selection).toEqual({})
    })
})

describe('S40 R-3.16 a guild, then its function', () => {
    async function opened() {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
            setCarts(state, AllCarts)
            setVesselsForSale(state, ['ship'])
            setShillings(state, seat, 9)
            state.getPlayerState(seat).guildsUsed = ['noble']
        })
        pickCard(turn.session)
        return turn
    }

    it('R-3.16 lights what can be done; a used guild stays unlit', async () => {
        const { session } = await opened()
        expect(session.guildPanel?.stage).toBe('guild')
        const targets = session.guild.pick?.targets
        assertExists(targets, 'R-3.16 The guilds are the pick')
        const lit = targets.filter(({ unlit }) => !unlit).map(({ target }) => target)
        expect(lit).toContain(guildTarget('merchant'))
        expect(lit).toContain(guildTarget('alchemist'))
        expect(lit).not.toContain(guildTarget('noble'))
        expect(targets.find(({ target }) => target === guildTarget('noble'))?.unlit).toBe(true)
        await pressTarget(session, guildTarget('noble'))
        expect(session.guild.value('guild')).toBeUndefined()
    })

    it('R-3.16.1 the board grows: its trade lit on it, each other open function its strip; a closed one is not drawn', async () => {
        const { session } = await opened()
        await pressTarget(session, guildTarget('merchant'))
        expect(session.guildPanel?.stage).toBe('grown')
        expect(session.guildPanel?.popup).toBeUndefined()
        const grown = grownOf(session)
        expect(grown.guild).toBe('merchant')
        expect(grown.opens.map(({ fn }) => fn)).toEqual(['pull'])
        expect(grown.medallion).toBeDefined()
        expect(grown.trade?.pieces.every(({ role }) => role === 'lit')).toBe(true)
        expect(grown.trade?.pieces.map(({ price }) => price).every((price) => price > 0)).toBe(true)
    })

    it('S62 Undo shrinks the grown board, then takes back the card', async () => {
        const { session } = await opened()
        await pressTarget(session, guildTarget('merchant'))
        await undo(session)
        expect(session.guildPanel?.stage).toBe('guild')
        expect(session.guild.grown).toBeUndefined()
        await undo(session)
        expect(session.turn.value('card')).toBeUndefined()
    })

    it('another lit board swaps the pick until a first good is staged, then takes no press', async () => {
        const { session } = await opened()
        await pressTarget(session, guildTarget('merchant'))
        await pressTarget(session, guildTarget('alchemist'))
        expect(session.guild.value('guild')).toBe('alchemist')
        await pressTarget(session, guildTarget('merchant'))
        const [first] = grownOf(session).trade?.pieces ?? []
        assertExists(first?.press, 'A lit good')
        await pressGrown(session, first.press)
        expect(session.guild.pick?.targets.filter(({ unlit }) => !unlit)).toEqual([])
        await pressTarget(session, guildTarget('alchemist'))
        expect(session.guild.value('guild')).toBe('merchant')
        expect(session.guild.value('trade')?.picks).toHaveLength(1)
    })

    it('R-4.6.4 a strip’s press grows its two boards, from-guild first', async () => {
        const { session } = await opened()
        await pressTarget(session, guildTarget('merchant'))
        const pull = grownOf(session).opens.find(({ fn }) => fn === 'pull')
        assertExists(pull, 'The pull strip')
        await pressGrown(session, pull.press)
        expect(session.guildPanel).toEqual({ stage: 'pair' })
        expect(grownOf(session).pair?.boards.map(({ guild }) => guild)).toEqual([
            'farmer',
            'merchant'
        ])
    })
})

describe('S41 R-4.6.4 a Merchant pull with both counts', () => {
    async function pulled() {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
        })
        await openFunction(turn.session, 'merchant', 'pull')
        await pressAll(turn.session, [good('iron'), good('iron'), good('wood')])
        return turn
    }

    it('R-4.6.4 one bin, two columns: the three lines glow, and the tab counts them', async () => {
        const { session } = await pulled()
        const pair = grownOf(session).pair
        expect(pair?.boards.find(({ guild }) => guild === 'merchant')?.lines).toHaveLength(3)
        expect(pair?.reward.pieces.at(0)).toEqual({ kind: 'lines', count: 3 })
    })

    it('R-X.2 it reveals writs, so it waits for Done; Undo takes back the last good', async () => {
        const turn = await pulled()
        const { session } = turn
        expect(allSentBy(turn)).toEqual([])
        await undo(session)
        expect(session.guild.value('picks')).toEqual([
            { kind: 'good', good: 'iron' },
            { kind: 'good', good: 'iron' }
        ])
        await pressItem(session, 'good:wood')
        await session.pressPlayedDone()
        await settled(session)
        expect(allSentBy(turn)[0]).toMatchObject({
            type: ActionType.GuildAction,
            params: { goods: ['iron', 'iron', 'wood'] }
        })
        expect(allSentBy(turn)[0]).not.toHaveProperty('params.count')
    })
})

async function feastAt(
    master: GuildId,
    arrange: (state: HydratedFeudumGameState, seats: GuildSeats) => void
): Promise<GuildTable> {
    const turn = await table((state, seats) => {
        const { seat, other } = seats
        setPawns(state, seat, ['monk', 'monk'])
        state.supply.haversack.sulfur -= 1
        state.getPlayerState(seat).barrel = 1
        setShillings(state, seat, 0)
        setBeads(state, { rosary: [], chickens: [] })
        setMaster(state, other, master)
        arrange(state, seats)
    })
    const { session } = turn
    pickCard(session)
    if (session.guild.value('guild') !== master) {
        await pressTarget(session, guildTarget(master))
    }
    if (!session.guild.grown?.pair) {
        const open = grownOf(session).opens.find(({ feast }) => feast !== undefined)
        assertExists(open, `The ${master} board lights a feast`)
        await pressGrown(session, open.press)
    }
    return turn
}

describe('S41 R-4.6.5 a Feast’s Farmer push asks Rows or Columns on its boards', () => {
    it('R-4.6.5 Farmer push: the two ways with their values; the press of one sends the feast, with no Done', async () => {
        const turn = await feastAt('farmer', (state) => {
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
        })
        const { session, other } = turn
        await pressAll(session, [good('iron'), good('iron'), good('wood')])
        const counts = grownOf(session).pair?.boards.flatMap(({ counts: on }) =>
            on ? on.choices : []
        )
        expect(counts?.map(({ count, points }) => [count, points])).toEqual([
            ['rows', 4],
            ['columns', 5]
        ])
        const rows = counts?.at(0)
        assertExists(rows, 'The boards offer rows')
        await pressGrown(session, rows.press)
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                spaceId: StandingSpace,
                opponentId: other,
                guildId: 'farmer',
                params: { goods: ['iron', 'iron', 'wood'], count: 'rows' }
            })
        ])
    })
})

describe('S46 R-4.6.3, R-1.1-H2 a Farmer trade made on the map', () => {
    const twoFarms = (state: HydratedFeudumGameState, { seat }: GuildSeats) => {
        ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 })
        ruleFarm(state, seat, emptySpace(state, 'farm'), { wood: 4 })
    }

    it('R-4.6.3 the map is the pick, and a guild area takes no press', async () => {
        const { session } = await table(twoFarms)
        await openFunction(session, 'farmer', 'trade')
        expect(session.guildPanel?.stage).toBe('map')
        expect(linesOf(session.actionPanel, 'flow')).toEqual([])
        expect(linesOf(session.actionPanel, 'spoken')).toContain('Farmer')
        await session.pressBoardTarget(guildTarget('merchant'))
        flushSync()
        expect(session.guild.value('guild')).toBe('farmer')
    })

    it('R-4.6.3 each farm lit with a tab of its goods; a press stages it, the rewards in pictures beside it', async () => {
        const turn = await table(twoFarms)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        const targets = session.guild.pick?.targets ?? []
        expect(targets).toHaveLength(2)
        expect(targets.map(({ notes }) => notes?.map(({ haul, art }) => [haul, art]))).toEqual([
            [['farm', [{ kind: 'good', good: 'food', count: 4 }]]],
            [['farm', [{ kind: 'good', good: 'wood', count: 4 }]]]
        ])
        expect(session.boardOffer.dimsRest).toBe(true)
        const farm = firstLit(session)
        await pressTarget(session, farm)
        expect(allSentBy(turn)).toEqual([])
        const popup = session.guildPanel?.popup
        expect(popup?.anchor).toBe(farm)
        expect(popup?.pictures).toBe(true)
        expect(popup?.choices.map(({ label, art }) => [label, art?.kind])).toEqual([
            ['2 shillings', 'reward'],
            ['1 food, 1 shilling', 'reward'],
            ['2 food', 'reward']
        ])
    })

    async function drawnTabs(
        session: FeudumGameSession,
        steps: () => Promise<void>
    ): Promise<BoardTarget[][]> {
        const seen: BoardTarget[][] = []
        const drawn = countChanges(() => {
            seen.push(session.boardChrome.offer.haul?.tabs.map(({ target }) => target) ?? [])
        })
        flushSync()
        await steps()
        flushSync()
        drawn.stop()
        return seen
    }
    const farmsOf = (session: FeudumGameSession) =>
        (session.guild.pick?.targets ?? []).map(({ target }) => target).toSorted()

    it('R-4.6.3 the farms’ tabs are drawn, though a pick with none was drawn at the same size before', async () => {
        const { session } = await table(twoFarms)
        const seen = await drawnTabs(session, () => openFunction(session, 'farmer', 'trade'))
        expect(farmsOf(session)).toHaveLength(2)
        expect(seen[0]).toEqual([])
        expect(seen.at(-1)?.toSorted()).toEqual(farmsOf(session))
    })

    it('R-4.6.3 the farms’ tabs go with the trade: none is left once it is undone', async () => {
        const { session } = await table(twoFarms)
        await openFunction(session, 'farmer', 'trade')
        const farms = farmsOf(session)
        const seen = await drawnTabs(session, async () => {
            while (session.guild.value('fn') !== undefined) {
                await undo(session)
            }
        })
        expect(seen[0]?.toSorted()).toEqual(farms)
        expect(seen.at(-1)).toEqual([])
    })

    it('R-4.6.3 a farm staged: the map is bright, nothing lit, and the other farm’s press takes its place', async () => {
        const turn = await table(twoFarms)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        const [farm, other] = (session.guild.pick?.targets ?? []).map(({ target }) => target)
        await pressTarget(session, farm)
        const { boardOffer } = session
        expect(boardOffer.dimsRest).toBe(false)
        expect(
            [...boardOffer.targets].map(([target, { role, chip }]) => [target, role, chip])
        ).toEqual([[other, 'open', undefined]])
        await pressTarget(session, other)
        expect(session.guildPanel?.popup?.anchor).toBe(other)
        expect([...session.boardOffer.targets.keys()]).toEqual([farm])
        expect(allSentBy(turn)).toEqual([])
        await undo(session)
        expect(session.guildPanel?.popup).toBeUndefined()
        expect(session.guild.pick?.targets.map(({ open }) => open)).toEqual([undefined, undefined])
    })

    it('R-4.6.3 a reward pressed, then the other farm while the send is on its way: the first farm goes with its reward, once', async () => {
        const turn = await table(twoFarms)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        const [farm, other] = (session.guild.pick?.targets ?? []).map(({ target }) => target)
        await pressTarget(session, farm)
        const sends = session.pressPopupChoice(popupRow(session, /^2 shillings/))
        expect(session.guild.value('split')).toBe(0)
        const changes = session.pressBoardTarget(other)
        expect(session.guild.value('farm')).toBe(other.replace('space:', ''))
        expect(session.guild.value('split')).toBeUndefined()
        expect(session.guild.donePlay).toBeUndefined()
        const done = session.pressPlayedDone()
        await Promise.all([sends, changes, done])
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.GuildAction,
                params: { farmSpaceId: farm.replace('space:', ''), takeFood: 0 }
            })
        ])
    })

    it('S62 Undo before the send takes the farm back', async () => {
        const turn = await table(twoFarms)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        await pressTarget(session, firstLit(session))
        await undo(session)
        expect(session.guildPanel?.popup).toBeUndefined()
        expect(session.guild.value('farm')).toBeUndefined()
        expect(session.guild.pick?.targets).toHaveLength(2)
        expect(allSentBy(turn)).toEqual([])
    })

    it('R-1.1-H2 a reward past the haversack is refused: it carries its reason and no press', async () => {
        const { session } = await table((state, seats) => {
            twoFarms(state, seats)
            state.getPlayerState(seats.other).goods.food += state.supply.haversack.food - 1
            state.supply.haversack.food = 1
        })
        await openFunction(session, 'farmer', 'trade')
        await pressTarget(session, firstLit(session))
        const choices = session.guildPanel?.popup?.choices ?? []
        expect(choices.map(({ refusal, press }) => [refusal, press !== undefined])).toEqual([
            [undefined, true],
            [undefined, true],
            ['The haversack holds 1 food.', false]
        ])
    })
})

describe('R-1.1-H2 a Farmer trade with no food in the haversack', () => {
    const noFood: GuildArrange = (state, { seat, other }) => {
        ruleFarm(state, seat, emptySpace(state, 'farm'), { wood: 4 })
        ruleFarm(state, seat, emptySpace(state, 'farm'), { iron: 2 })
        state.getPlayerState(other).goods.food += state.supply.haversack.food
        state.supply.haversack.food = 0
    }

    it('asks no split: every reward is a shilling, and Done sends it with no food', async () => {
        const turn = await table(noFood)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        await pressTarget(session, firstLit(session))
        expect(session.guildPanel?.popup).toBeUndefined()
        expect(session.guild.entry('split')).toEqual({ value: 0, source: 'auto' })
        // R-4.6.3 A lone choice never completes a send: Done on the played card does.
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        await session.pressPlayedDone()
        await settled(session)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            type: ActionType.GuildAction,
            params: { takeFood: 0 }
        })
    })

    it('a farm pressed in another’s place, and again once Done has sent: one send, of the farm Done was pressed for', async () => {
        const turn = await table(noFood)
        const { session } = turn
        await openFunction(session, 'farmer', 'trade')
        const [farm, other] = (session.guild.pick?.targets ?? []).map(({ target }) => target)
        await pressTarget(session, farm)
        await session.pressBoardTarget(other)
        await settled(session)
        expect(session.guild.value('farm')).toBe(other.replace('space:', ''))
        expect(session.guild.entry('split')).toEqual({ value: 0, source: 'auto' })
        expect(allSentBy(turn)).toEqual([])
        const sends = session.pressPlayedDone()
        const changes = session.pressBoardTarget(farm)
        const again = session.pressPlayedDone()
        await Promise.all([sends, changes, again])
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.GuildAction,
                params: { farmSpaceId: other.replace('space:', ''), takeFood: 0 }
            })
        ])
    })
})

describe('S42 R-4.6.4 a pull that completes nothing', () => {
    it('R-4.6.4 a grey tab, no writ; Done sends it', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
        })
        await openFunction(turn.session, 'merchant', 'pull')
        await pressAll(turn.session, [good('iron')])
        const reward = grownOf(turn.session).pair?.reward
        expect(reward?.reached).toBe(false)
        expect(reward?.pieces.some(({ kind }) => kind === 'writ')).toBe(false)
        await turn.session.pressPlayedDone()
        await settled(turn.session)
        expect(allSentBy(turn)).toHaveLength(1)
    })
})

describe('S40 R-4.6.3, R-4.6.2 a trade on the grown board', () => {
    async function merchant(arrange?: GuildArrange): Promise<GuildTable> {
        const turn = await table((state, seats) => {
            setMarket(state, { iron: 4, wood: 4, sulfur: 4 })
            setShillings(state, seats.seat, 30)
            setVesselsForSale(state, ['ship'])
            arrange?.(state, seats)
        })
        pickCard(turn.session)
        // R-3.16.3
        expect(turn.session.turnPanel?.modes).toEqual([])
        await pressTarget(turn.session, guildTarget('merchant'))
        return turn
    }

    function goodPiece(session: FeudumGameSession, good: string) {
        const piece = grownOf(session).trade?.pieces.find(
            ({ role, pick }) => role === 'lit' && pick.kind === 'good' && pick.good === good
        )
        assertExists(piece?.press, `A lit ${good}`)
        return piece.press
    }

    async function buy(session: FeudumGameSession, ...goods: string[]): Promise<void> {
        for (const good of goods) {
            await pressGrown(session, goodPiece(session, good))
        }
    }

    async function done(turn: GuildTable): Promise<void> {
        await turn.session.pressPlayedDone()
        flushSync()
        await settled(turn.session)
    }

    function wine(session: FeudumGameSession) {
        return grownOf(session).trade?.wine ?? []
    }

    it('R-4.6.3 a press stages a good: no send, the next of its bin lit, Done on the played card', async () => {
        const turn = await merchant()
        const { session } = turn
        const before = grownOf(session).trade?.pieces.find(
            ({ pick }) => pick.kind === 'good' && pick.good === 'iron'
        )
        await buy(session, 'iron')
        expect(allSentBy(turn)).toEqual([])
        const pieces = grownOf(session).trade?.pieces ?? []
        expect(pieces.filter(({ role }) => role === 'staged').map(({ id }) => id)).toEqual([
            before?.id
        ])
        const next = pieces.find(
            ({ role, pick }) => role === 'lit' && pick.kind === 'good' && pick.good === 'iron'
        )
        expect(next?.id).not.toBe(before?.id)
        expect(session.playedControls?.done).toBe('Done')
        expect(session.playedControls?.goods).toEqual({ most: 3, bought: 1 })
    })

    it('R-4.6.3 Done sends what is staged as one trade', async () => {
        const turn = await merchant()
        await buy(turn.session, 'iron', 'wood')
        await done(turn)
        const sent = allSentBy(turn)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            type: ActionType.GuildAction,
            guildId: 'merchant',
            fn: 'trade',
            params: { goods: ['iron', 'wood'] }
        })
    })

    it('R-4.6.3 the third good sends at once', async () => {
        const turn = await merchant()
        await buy(turn.session, 'iron', 'iron')
        expect(allSentBy(turn)).toEqual([])
        await buy(turn.session, 'wood')
        expect(allSentBy(turn)).toHaveLength(1)
        expect(allSentBy(turn)[0]).toMatchObject({ params: { goods: ['iron', 'iron', 'wood'] } })
    })

    it('S62 one Undo before the send takes back every staged good, and sends nothing', async () => {
        const turn = await merchant()
        await buy(turn.session, 'iron', 'wood')
        await undo(turn.session)
        expect(turn.session.guild.value('trade')).toBeUndefined()
        expect(grownOf(turn.session).trade?.pieces.every(({ role }) => role === 'lit')).toBe(true)
        expect(turn.session.playedControls?.forfeit).toBe('Forfeit')
        expect(allSentBy(turn)).toEqual([])
    })

    it('R-4.10.2 a sulfur bought shows its pair with neither picked; Done sends it to the supply', async () => {
        const turn = await merchant()
        await buy(turn.session, 'sulfur')
        expect(wine(turn.session).map(({ index, picked }) => [index, picked])).toEqual([
            [0, undefined]
        ])
        await done(turn)
        expect(allSentBy(turn)[0]).toMatchObject({ params: { goods: ['sulfur'] } })
        expect(allSentBy(turn)[0]).not.toHaveProperty('params.sulfurToBarrel')
    })

    it('R-4.10.2 the barrel chip sends it into the barrel', async () => {
        const turn = await merchant()
        await buy(turn.session, 'sulfur')
        const [pair] = wine(turn.session)
        assertExists(pair, 'The sulfur’s pair')
        await pressGrown(turn.session, () => {
            pair.press('barrel')
        })
        expect(wine(turn.session)[0]?.picked).toBe('barrel')
        await done(turn)
        expect(allSentBy(turn)[0]).toMatchObject({
            params: { goods: ['sulfur'], sulfurToBarrel: 1 }
        })
    })

    it('R-4.10.2 another good sends an undecided sulfur to the supply', async () => {
        const turn = await merchant()
        await buy(turn.session, 'sulfur', 'iron')
        expect(wine(turn.session)[0]?.picked).toBe('supply')
    })

    it('R-4.10.2 a third good that is a sulfur waits for its chip, and the chip pressed sends', async () => {
        const turn = await merchant()
        await buy(turn.session, 'iron', 'wood', 'sulfur')
        expect(allSentBy(turn)).toEqual([])
        const pair = wine(turn.session).find(({ picked }) => picked === undefined)
        assertExists(pair, 'The third good’s pair')
        await pressGrown(turn.session, () => {
            pair.press('barrel')
        })
        expect(allSentBy(turn)).toHaveLength(1)
        expect(allSentBy(turn)[0]).toMatchObject({
            params: { goods: ['iron', 'wood', 'sulfur'], sulfurToBarrel: 1 }
        })
    })

    it('R-4.10.2 two sulfurs get a pair each, and both into the barrel send two', async () => {
        const turn = await merchant()
        await buy(turn.session, 'sulfur', 'sulfur')
        expect(wine(turn.session).map(({ index }) => index)).toEqual([0, 1])
        for (const index of [0, 1]) {
            const pair = wine(turn.session).find((one) => one.index === index)
            assertExists(pair, `Pair ${index}`)
            await pressGrown(turn.session, () => {
                pair.press('barrel')
            })
        }
        await done(turn)
        expect(allSentBy(turn)[0]).toMatchObject({
            params: { goods: ['sulfur', 'sulfur'], sulfurToBarrel: 2 }
        })
    })

    it('R-4.10.2 a full barrel shows no chips', async () => {
        const turn = await merchant((state, { seat }) => {
            fillBarrel(state, seat, WineBarrelCapacity - state.getPlayerState(seat).barrel)
        })
        await buy(turn.session, 'sulfur')
        expect(wine(turn.session)).toEqual([])
    })

    it('R-4.6.2 an Alchemist vessel press sends it', async () => {
        const turn = await merchant()
        await pressTarget(turn.session, guildTarget('alchemist'))
        await pressGrown(turn.session, litPiece(turn.session, 'vessel:ship').press)
        expect(allSentBy(turn)).toHaveLength(1)
        expect(allSentBy(turn)[0]).toMatchObject({
            guildId: 'alchemist',
            fn: 'trade',
            params: { vesselType: 'ship' }
        })
    })

    it('R-4.6-H1 a Noble trade counts two seals: Done after the first, the second sends', async () => {
        const turn = await merchant((state) => {
            setScrolls(state, [R1C1, R1C2, R1C3])
        })
        await pressTarget(turn.session, guildTarget('noble'))
        expect(turn.session.playedControls?.goods).toEqual({ most: 2, bought: 0 })
        await pressGrown(turn.session, litPiece(turn.session, `scroll:${R1C1}`).press)
        expect(turn.session.playedControls?.done).toBe('Done')
        expect(allSentBy(turn)).toEqual([])
        await pressGrown(turn.session, litPiece(turn.session, `scroll:${R1C3}`).press)
        expect(allSentBy(turn)[0]).toMatchObject({
            guildId: 'noble',
            params: { scrollSpaces: [R1C1, R1C3] }
        })
    })

    it('R-4.6-H1 with no seal on the scrolls the Noble stays dark', async () => {
        const { session } = await merchant()
        expect(
            session.guild.pick?.targets.find(({ target }) => target === guildTarget('noble'))?.unlit
        ).toBe(true)
    })
})

describe('S43 R-4.6.5, R-4.6.6 an Alchemist push', () => {
    it('R-4.6-H4 the next barrel lit at its place; its markers land in every Knight row', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'alchemist')
            setCarts(state, AllCarts)
        })
        const { session } = turn
        await openFunction(session, 'alchemist', 'push')
        const barrel = () =>
            grownOf(session)
                .pair?.boards.flatMap(({ pieces }) => pieces)
                .find(({ id, role }) => id === 'invention:krud-barrel' && role === 'lit')?.box
        const first = barrel()
        await pressItem(session, 'invention:ship')
        expect(barrel()).toEqual(first)
        await pressItem(session, 'invention:krud-barrel')
        const [alchemist, knight] = grownOf(session).pair?.boards ?? []
        const rows = knightRows(session.gameState)
        expect(
            knight?.landed.filter(({ piece }) => piece.kind === 'marker').length
        ).toBeGreaterThanOrEqual(rows.length)
        expect(alchemist?.landed.filter(({ piece }) => piece.kind === 'vessel')).toHaveLength(1)
        expect(barrel()).not.toEqual(first)
    })
})

describe('S44 R-4.6.3, R-4.2.4 a Knight trade that tames, on the board', () => {
    let deploy: readonly SpaceId[] = []

    async function row4() {
        const turn = await table((state, { seat }) => {
            const markers = [0, 0, 0, 0]
            markers[seatRowIndex(state, seat)] = 4
            setRowMarkers(state, markers)
            setShillings(state, seat, 9)
            setMarket(state, { iron: 4 })
            deploy = [ruleTown(state, seat), ruleTown(state, seat)]
        })
        const { session } = turn
        await openFunction(session, 'knight', 'trade')
        return turn
    }

    const tames = (session: FeudumGameSession) => grownOf(session).trade?.tames ?? []

    function tame(session: FeudumGameSession, monster: string) {
        const chip = tames(session).find((one) => one.monster === monster)
        assertExists(chip, `A Tame chip for the ${monster}`)
        return chip
    }

    it('R-4.6.3 the row lit at its price; its press stages it and offers a chip per monster', async () => {
        const turn = await row4()
        const { session } = turn
        expect(session.guild.entry('guild')?.source).toBe('manual')
        const row = litPiece(session, 'row:seat')
        expect(row.price).toBe(3)
        expect(tames(session)).toEqual([])
        await pressGrown(session, row.press)
        expect(allSentBy(turn)).toEqual([])
        expect(tames(session).map(({ monster }) => monster)).toEqual(['behemoth', 'sea-serpent'])
        expect(session.playedControls?.done).toBe('Done')
    })

    it('R-4.6.3 a Tame chip shrinks the board and lights its spaces; a space press sends the tame', async () => {
        const turn = await row4()
        const { session } = turn
        await pressGrown(session, litPiece(session, 'row:seat').press)
        await pressGrown(session, tame(session, 'behemoth').press)
        expect(allSentBy(turn)).toEqual([])
        expect(session.guild.grown).toBeUndefined()
        expect(session.guildPanel?.stage).toBe('map')
        const lit = (session.guild.pick?.targets ?? []).map(({ target }) => target)
        expect(lit).toEqual(expect.arrayContaining(deploy.map(spaceTarget)))
        const [spaceId] = deploy
        assertExists(spaceId, 'A space is ruled')
        await pressTarget(session, spaceTarget(spaceId))
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                guildId: 'knight',
                fn: 'trade',
                params: { monster: 'behemoth', deploySpaceId: spaceId }
            })
        ])
    })

    it('S62 one Undo from the map takes back the whole trade, the board grown again', async () => {
        const turn = await row4()
        const { session } = turn
        await pressGrown(session, litPiece(session, 'row:seat').press)
        await pressGrown(session, tame(session, 'behemoth').press)
        await undo(session)
        expect(session.guild.value('trade')).toBeUndefined()
        expect(grownOf(session).trade?.pieces.map(({ role }) => role)).toEqual(['lit'])
        expect(tames(session)).toEqual([])
        expect(allSentBy(turn)).toEqual([])
    })

    it('R-4.6.3 each cross turns its monster down; the last one sends the row alone', async () => {
        const turn = await row4()
        const { session } = turn
        await pressGrown(session, litPiece(session, 'row:seat').press)
        await pressGrown(session, tame(session, 'sea-serpent').decline)
        expect(tames(session).map(({ monster }) => monster)).toEqual(['behemoth'])
        expect(allSentBy(turn)).toEqual([])
        await pressGrown(session, tame(session, 'behemoth').decline)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ guildId: 'knight', fn: 'trade', params: {} })
        ])
    })

    it('R-4.6.3 Done takes the row and tames nothing', async () => {
        const turn = await row4()
        await pressGrown(turn.session, litPiece(turn.session, 'row:seat').press)
        await turn.session.pressPlayedDone()
        await settled(turn.session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ guildId: 'knight', fn: 'trade', params: {} })
        ])
    })
})

describe('S45 R-4.6.5 a Feast’s Knight push, on its boards', () => {
    async function pushed() {
        return feastAt('knight', (state) => {
            setRowMarkers(state, [1, 1, 1])
            setScrolls(state, [R1C3])
        })
    }

    const pieceIds = (session: FeudumGameSession, role: string) =>
        (grownOf(session).pair?.boards ?? []).flatMap(({ pieces }) =>
            pieces.filter((piece) => piece.role === role).map(({ id }) => id)
        )

    it('R-4.6.5 a row, then its space: the row stays ringed, and a scroll with a seal on it is not lit', async () => {
        const { session } = await pushed()
        expect(pieceIds(session, 'lit')).not.toContain(`scroll:${R1C1}`)
        await pressItem(session, 'row:knight-row-1')
        expect(pieceIds(session, 'lit')).toContain(`scroll:${R1C1}`)
        expect(pieceIds(session, 'lit')).not.toContain(`scroll:${R1C3}`)
        expect(pieceIds(session, 'staged')).toContain('row:knight-row-1')
    })

    it('R-4.6.5 fewer than stated: Done sends a whole pair as a Feast', async () => {
        const turn = await pushed()
        const { session, other } = turn
        await pressItem(session, 'row:knight-row-1')
        expect(grownOf(session).pair?.ready).toBe(false)
        await pressItem(session, `scroll:${R1C1}`)
        expect(grownOf(session).pair?.ready).toBe(true)
        if (allSentBy(turn).length === 0) {
            await session.pressPlayedDone()
            await settled(session)
        }
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                opponentId: other,
                guildId: 'knight',
                params: { knightRows: ['knight-row-1'], scrollSpaces: [R1C1] }
            })
        ])
    })
})

describe('S46 R-4.6.3, R-4.6-H2 a draw of two beads, on the board', () => {
    it('R-X.2 both candidates lit as one; a lone guild’s press stages it for Done, with no confirm', async () => {
        const turn = await table((state, { seat }) => {
            setBeads(state, { rosary: [5, 2], chickens: [] })
            setShillings(state, seat, 9)
        })
        const { session } = turn
        await openFunction(session, 'monk', 'trade')
        const beads = litPiece(session, 'beads')
        expect(beads.tabAt).toBe('medallion')
        expect(allSentBy(turn)).toEqual([])
        await pressGrown(session, beads.press)
        // R-4.6.3 The Monk the lone guild lit, picked for the seat.
        expect(session.guild.entry('guild')?.source).toBe('auto')
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        await session.pressPlayedDone()
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ guildId: 'monk', fn: 'trade', params: {} })
        ])
    })
})

describe('S47 R-3.16.3 a Feast’s stages, on the one Guild pick', () => {
    async function feast(third: 'noble' | 'farmer' = 'noble') {
        const turn = await table((state, { seat, other, third: thirdSeat }) => {
            setPawns(state, seat, ['knight', 'knight'])
            state.supply.haversack.sulfur -= 1
            state.getPlayerState(seat).barrel = 1
            setShillings(state, seat, 0)
            setBeads(state, { rosary: [], chickens: [] })
            setMaster(state, other, 'merchant')
            setMaster(state, thirdSeat, third)
            setMarket(state, { wood: 2 })
            setBarn(state, { wood: 1 })
            const [, second] = state.getPlayerState(seat).pawns
            const [, otherSecond] = state.getPlayerState(other).pawns
            assertExists(second, 'The seat has a second pawn')
            assertExists(otherSecond, 'The opponent has a second pawn')
            second.spaceId = SecondSpace
            otherSecond.spaceId = SecondSpace
        })
        pickCard(turn.session)
        return turn
    }

    /**
     * Two boards lit (the Farmer's master met on the standing space too), so the seat presses the
     * map: the second space is the Merchant's master's alone, so its lone feast opens there.
     */
    async function staged() {
        const turn = await feast('farmer')
        const { session } = turn
        expect(session.guild.entry('guild')).toBeUndefined()
        await pressTarget(session, spaceTarget(SecondSpace))
        expect(grownOf(session).pair?.fn).toBe('push')
        await pressItem(session, 'good:wood')
        expect(session.guild.value('picks')).toHaveLength(1)
        return turn
    }

    it('R-3.4 the card asks no mode: no Feast row; the lone feast opens with no space lit', async () => {
        const { session } = await feast()
        expect(session.turnPanel?.modes).toEqual([])
        expect(grownOf(session).pair?.fn).toBe('push')
        expect(session.guild.pick?.targets.filter((target) => !('unlit' in target))).toEqual([])
    })

    it('R-3.16.3 each meeting space is lit with the seats met there and its cost, beside the boards', async () => {
        const { session, other, third } = await feast('farmer')
        const notesAt = (spaceId: SpaceId) =>
            session.guild.pick?.targets.find(({ target }) => target === spaceTarget(spaceId))?.notes
        const noteOf = (...guests: string[]) => ({
            kind: 'cost',
            label: `Feast with ${guests.map((id) => session.getPlayerName(id)).join(' or ')}, 1 barrel sulfur`,
            art: [
                ...guests.map((playerId) => ({ kind: 'marker', playerId })),
                { kind: 'barrel', holds: 'sulfur' }
            ]
        })
        expect(notesAt(StandingSpace)).toEqual([noteOf(other, third)])
        expect(notesAt(SecondSpace)).toEqual([noteOf(other)])
    })

    it('R-3.16.3 a function where nothing could move is not lit: the Noble master’s push has no seal to move', async () => {
        const { session } = await feast()
        // The Merchant alone is lit, so it grows for the seat.
        expect(session.guild.entry('guild')).toEqual({ value: 'merchant', source: 'auto' })
        expect(grownOf(session).pair?.guild).toBe('merchant')
    })

    it('R-3.16.3, R-3.16-H2 the tab adds the feast’s +3, no reeve; the last good sends a Feast at the space pressed', async () => {
        const turn = await staged()
        const { session, other } = turn
        const kinds = grownOf(session).pair?.reward.pieces.map(({ kind }) => kind)
        expect(kinds?.at(-1)).toBe('feast')
        expect(kinds).not.toContain('reeve')
        expect(allSentBy(turn)).toEqual([])
        await pressItem(session, 'good:wood')
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                spaceId: SecondSpace,
                opponentId: other,
                guildId: 'merchant',
                params: { goods: ['wood', 'wood'] }
            })
        ])
    })

    it('1 R-3.16.3 setting the space clears the guild, the feast and the picks', async () => {
        const { session } = await staged()
        session.guild.set('feastSpace', StandingSpace)
        flushSync()
        expect(session.guild.entry('guild')?.source).not.toBe('manual')
        expect(session.guild.entry('feastOf')?.source).not.toBe('manual')
        expect(session.guild.value('picks')).toBeUndefined()
    })

    it('2 R-3.16.3 Undo pops the highest manual stage, and undoes no Action', async () => {
        const turn = await staged()
        const { session } = turn
        await undo(session)
        expect(session.guild.value('picks') ?? []).toEqual([])
        expect(session.guild.value('feastSpace')).toBe(SecondSpace)
        await undo(session)
        expect(session.guild.value('feastSpace')).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
    })

    it('3 R-3.16.3 Undo with nothing manual goes on to the card', async () => {
        const turn = await feast()
        const { session } = turn
        expect(session.guild.hasManual).toBe(false)
        expect(session.guild.localSelection.undo()).toBe(false)
        await undo(session)
        expect(session.turn.mode).toBeUndefined()
        expect(session.guildPanel).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
    })

    it('4 R-3.16.3 a stage the order lacks throws', () => {
        const lacking = new StagedDraft<GuildDraftValues>(
            GuildStageOrder.filter((stage) => stage !== 'feastOf')
        )
        expect(() => {
            lacking.set('feastOf', { opponentId: 'a', guildId: 'merchant' })
        }).toThrow(/does not exist in stage order/)
    })

    it('5 R-3.16.3 the card pressed again ends the draft', async () => {
        const turn = await staged()
        const { session } = turn
        pickCard(session)
        expect(session.guild.selection).toEqual({})
        expect(session.guildPanel).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
    })
})

describe('S48 R-4.6.2, R-4.3-H3 a price short of what a tile can bring', () => {
    it('R-4.6.2 a function short of shillings is not drawn: a tile brings no shilling', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
            setMarket(state, { iron: 3 })
            setShillings(state, seat, 0)
            giveTile(state, seat)
        })
        const { session, seat } = turn
        expect(session.gameState.getPlayerState(seat).regionTiles).toHaveLength(1)
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        const { opens } = grownOf(session)
        expect(opens.map(({ fn, feast }) => ({ fn, short: feast?.short }))).toEqual([
            { fn: 'pull', short: undefined },
            { fn: 'push', short: true }
        ])
        await pressGrown(session, opens[0].press)
        expect(session.guild.value('fn')).toBe('pull')
        expect(session.guild.grown?.pair?.fn).toBe('pull')
        expect(session.guild.grown?.opens).toEqual([])
        expect(JSON.stringify(session.guildPanel)).not.toMatch(/cover/i)
    })

    it('R-4.3-H3 a Feast short of barrel sulfur, with a tile, lights its space, and opens only once that is paid', async () => {
        const turn = await table((state, { seat, other }) => {
            setPawns(state, seat, ['knight'])
            setMaster(state, other, 'merchant')
            setMarket(state, { wood: 2 })
            setBarn(state, { wood: 1 })
            state.getPlayerState(seat).barrel = 0
            giveTile(state, seat)
        })
        const { session } = turn
        pickCard(session)
        expect(session.turnPanel?.modes).toEqual([])
        const lit = (session.guild.pick?.targets ?? []).filter(({ unlit }) => !unlit)
        expect(lit.flatMap(({ target }) => (target.startsWith('space:') ? [target] : []))).toEqual([
            spaceTarget(StandingSpace)
        ])
        expect(session.guild.value('feastOf')).toBeUndefined()
    })

    it('R-3.4 a Feast short of barrel sulfur, with no tile, is not lit', async () => {
        const turn = await table((state, { seat, other }) => {
            setPawns(state, seat, ['knight'])
            setMaster(state, other, 'merchant')
            state.getPlayerState(seat).barrel = 0
        })
        pickCard(turn.session)
        const lit = (turn.session.guild.pick?.targets ?? []).filter(({ unlit }) => !unlit)
        expect(lit.some(({ target }) => target.startsWith('space:'))).toBe(false)
    })
})

describe('R-3.16 pick conventions: a lone choice and its send', () => {
    async function aloneAlchemist(): Promise<GuildTable> {
        return table((state, { seat }) => {
            setVesselsForSale(state, ['ship', 'submersible'])
            setShillings(state, seat, 9)
            setMarket(state, { saltpeter: 0, sulfur: 0, iron: 0, wood: 0, food: 0 })
            setBeads(state, { rosary: [], chickens: [] })
            setRowMarkers(state, [])
        })
    }

    it('a lone guild is auto, so a finishing press stages for Done', async () => {
        const turn = await aloneAlchemist()
        const { session } = turn
        pickCard(session)
        expect(session.guild.entry('guild')).toEqual({ value: 'alchemist', source: 'auto' })
        await pressGrown(session, litPiece(session, 'vessel:ship').press)
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        await session.pressPlayedDone()
        await settled(session)
        expect(allSentBy(turn)[0]).toMatchObject({ params: { vesselType: 'ship' } })
    })

    it('a lone trade lights on its board, and its finishing press sends', async () => {
        const turn = await table((state, { seat }) => {
            const markers = [0, 0, 0, 0]
            markers[seatRowIndex(state, seat)] = 1
            setRowMarkers(state, markers)
            setShillings(state, seat, 9)
            setMarket(state, { iron: 4 })
        })
        const { session } = turn
        pickCard(session)
        await pressTarget(session, guildTarget('knight'))
        expect(session.guild.value('fn')).toBeUndefined()
        expect(session.guildPanel?.stage).toBe('grown')
        await pressGrown(session, litPiece(session, 'row:seat').press)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ guildId: 'knight', fn: 'trade', params: {} })
        ])
    })

    it('Undo takes back a staged vessel', async () => {
        const turn = await aloneAlchemist()
        const { session } = turn
        pickCard(session)
        await pressGrown(session, litPiece(session, 'vessel:ship').press)
        await undo(session)
        expect(session.guild.value('trade')).toBeUndefined()
        expect(litPiece(session, 'vessel:ship')).toBeDefined()
    })
})

describe('R-X.1 who has it (contract: Coexistence and precedence)', () => {
    const merchant = Families.find(({ guildId, fn }) => guildId === 'merchant' && fn === 'pull')

    async function staged() {
        assertExists(merchant, 'The table holds a Merchant pull')
        const turn = await atBench(merchant)
        await pressAll(turn.session, merchant.presses.slice(0, 1))
        return turn
    }

    it('another seat has no panel and no pick', async () => {
        const turn = await staged()
        const watching = await turn.host.openSeat(turn.other)
        expect(watching.guildPanel).toBeUndefined()
        expect(watching.guild.pick).toBeUndefined()
        await watching.pressTurnTarget(guildTarget('merchant'))
        expect(watching.guild.selection).toEqual({})
    })

    it('History View lights no pick, a press does nothing, and the picks do not come back', async () => {
        const turn = await staged()
        const { session } = turn
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.guildPanel).toBeUndefined()
        expect(session.guild.selection).toEqual({})
        await session.pressTurnTarget(guildTarget('merchant'))
        await session.sendTurnCard()
        expect(allSentBy(turn)).toEqual([])
        session.history.goToEnd()
        await settled(session)
        expect(session.guild.value('picks') ?? []).toEqual([])
    })

    it('the board asks through the card’s own pick', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
            setVesselsForSale(state, ['ship'])
            setShillings(state, seat, 9)
        })
        pickCard(turn.session)
        expect(turn.session.boardOffer.targets.has(guildTarget('merchant'))).toBe(true)
        expect(turn.session.boardOffer.dimsRest).toBe(true)
    })
})
