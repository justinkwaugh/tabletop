import {
    setBarn,
    setCarts,
    setJourneyman,
    setMarket,
    setMaster,
    setBeads,
    setRowMarkers,
    setScrolls
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    cartsHold,
    GuildIds,
    knightRows,
    marketHolds,
    type GuildFunctionName,
    type GuildId,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { type GuildArrange, type GuildTable, guildTable } from '$lib/testing/guildTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    allSentBy,
    grownOf,
    openGuildFunction,
    pressGrown,
    undo
} from '$lib/testing/sessionSteps.js'
import type { GuildPairView, PairPiece } from './guildPair.js'
import type { FeudumGameSession } from './session.svelte.js'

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
const R2C1 = 'guild.noble.scroll.r2c1'
const AllCarts = { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 }
const FullMarket = { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 }

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function opened(
    guild: GuildId,
    fn: GuildFunctionName,
    arrange: GuildArrange,
    cards?: Parameters<typeof guildTable>[1]
): Promise<GuildTable> {
    const turn = await guildTable(arrange, cards)
    host = turn.host
    flushSync()
    await openGuildFunction(turn.session, guild, fn)
    return turn
}

function pairOf(session: FeudumGameSession): GuildPairView {
    const { pair } = grownOf(session)
    assertExists(pair, 'A pull or a push stands on its two boards')
    return pair
}

function lit(session: FeudumGameSession): readonly (PairPiece & { board: GuildId })[] {
    return pairOf(session).boards.flatMap(({ guild, pieces }) =>
        pieces.filter(({ role }) => role === 'lit').map((piece) => ({ ...piece, board: guild }))
    )
}

function drawnOn(session: FeudumGameSession, guild: GuildId): HydratedFeudumGameState {
    const board = pairOf(session).boards.find((one) => one.guild === guild)
    assertExists(board, `No ${guild} board in the pair`)
    return board.state
}

async function pressPiece(session: FeudumGameSession, id: string): Promise<void> {
    const piece = lit(session).find((one) => one.id === id)
    assertExists(
        piece?.press,
        `No lit ${id} in ${lit(session)
            .map((one) => one.id)
            .join()}`
    )
    await pressGrown(session, piece.press)
}

async function done(session: FeudumGameSession): Promise<void> {
    await session.pressPlayedDone()
    flushSync()
    await settled(session)
}

const guildAction = (guildId: GuildId, fn: GuildFunctionName, params: Record<string, unknown>) =>
    expect.objectContaining({ type: ActionType.GuildAction, guildId, fn, params })

const merchantPull: GuildArrange = (state, { seat, other }) => {
    setJourneyman(state, seat, 'merchant', other)
    setBarn(state, { iron: 2, wood: 1 })
    setMarket(state, FullMarket)
}

describe('S41 R-4.6.4 a Merchant pull on the Farmer and Merchant boards', () => {
    it('R-3.16.1 the strip opens it on two boards, in the ring’s order, nothing in the tray', async () => {
        const { session } = await opened('merchant', 'pull', merchantPull)
        const pair = pairOf(session)
        expect(pair.boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['farmer', false],
            ['merchant', true]
        ])
        expect(session.guildPanel).toEqual({ stage: 'pair' })
        expect(lit(session).map(({ id, board }) => [id, board])).toEqual([
            ['good:iron', 'farmer'],
            ['good:wood', 'farmer']
        ])
    })

    it('R-4.6.4 each press stages a good into its bin, sending nothing; the lines glow; Done sends one pull', async () => {
        const turn = await opened('merchant', 'pull', merchantPull)
        const { session } = turn
        await pressPiece(session, 'good:iron')
        expect(allSentBy(turn)).toEqual([])
        expect(pairOf(session).boards[1]?.landed).toHaveLength(1)
        expect(session.playedControls?.done).toBeUndefined()
        await pressPiece(session, 'good:iron')
        expect(session.playedControls?.doneReady).toBeUndefined()
        await pressPiece(session, 'good:wood')
        const pair = pairOf(session)
        expect(lit(session)).toEqual([])
        expect(pair.boards[1]?.landed).toHaveLength(3)
        expect(pair.boards[1]?.lines).toHaveLength(3)
        expect(pair.reward.reached).toBe(true)
        expect(pair.reward.pieces).toEqual([
            { kind: 'lines', count: 3 },
            { kind: 'vp', low: 3, high: 3 },
            { kind: 'writ', low: 1, high: 1 }
        ])
        // R-X.2 It draws writs.
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls).toMatchObject({ done: 'Done', doneReady: true })
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('merchant', 'pull', { goods: ['iron', 'iron', 'wood'] })
        ])
        expect(session.gameState.flow.writDraw).toBeDefined()
    })

    it('R-4.6.1 a staged good leaves the barn on the grown board; Undo puts it back; the table keeps State', async () => {
        const turn = await opened('merchant', 'pull', merchantPull)
        const { session } = turn
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:wood')
        expect(drawnOn(session, 'farmer').guilds.farmer.barn).toMatchObject({ iron: 0, wood: 0 })
        expect(session.gameState.guilds.farmer.barn).toMatchObject({ iron: 2, wood: 1 })
        await undo(session)
        expect(drawnOn(session, 'farmer').guilds.farmer.barn).toMatchObject({ iron: 0, wood: 1 })
        expect(session.gameState.guilds.farmer.barn).toMatchObject({ iron: 2, wood: 1 })
    })

    it('S62 Undo before the send takes back the latest good, and sends nothing', async () => {
        const turn = await opened('merchant', 'pull', merchantPull)
        const { session } = turn
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:wood')
        await undo(session)
        expect(pairOf(session).boards[1]?.landed).toHaveLength(1)
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:wood')
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('merchant', 'pull', { goods: ['iron', 'iron', 'wood'] })
        ])
    })
})

describe('S42 R-4.6.4 a Merchant pull below the threshold', () => {
    it('R-4.6.4 a grey 0 tab; Done scores nothing and deals no writ', async () => {
        const turn = await opened('merchant', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
        })
        const { session } = turn
        const score = session.gameState.getPlayerState(turn.seat).score
        await pressPiece(session, 'good:iron')
        const { reward } = pairOf(session)
        expect(reward.reached).toBe(false)
        expect(reward.pieces).toEqual([
            { kind: 'lines', count: 0 },
            { kind: 'vp', low: 0, high: 0 }
        ])
        await done(session)
        expect(allSentBy(turn)).toEqual([guildAction('merchant', 'pull', { goods: ['iron'] })])
        expect(session.gameState.getPlayerState(turn.seat).score).toBe(score)
        expect(session.gameState.flow.writDraw).toBeUndefined()
    })
})

describe('R-4.6.5 a Merchant push and an Alchemist pull: market to carts', () => {
    it('R-4.6.5 Merchant push: market goods lit on the Merchant, each lands in its cart; the last sends', async () => {
        const turn = await opened('merchant', 'push', (state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, FullMarket)
        })
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['merchant', 'alchemist'])
        expect(new Set(lit(session).map(({ board }) => board))).toEqual(new Set(['merchant']))
        await pressPiece(session, 'good:wood')
        expect(marketHolds(drawnOn(session, 'merchant')).wood).toBe(FullMarket.wood - 1)
        expect(marketHolds(session.gameState).wood).toBe(FullMarket.wood)
        expect(cartsHold(drawnOn(session, 'alchemist'))).toEqual(cartsHold(session.gameState))
        await pressPiece(session, 'good:food')
        await pressPiece(session, 'good:sulfur')
        expect(pairOf(session).boards[1]?.landed).toHaveLength(3)
        // R-4.6-H5 Every good that fits must move: four, so three can't be sent yet.
        expect(session.playedControls?.done).toBeUndefined()
        await pressPiece(session, 'good:saltpeter')
        expect(allSentBy(turn)).toEqual([
            guildAction('merchant', 'push', { goods: ['wood', 'food', 'sulfur', 'saltpeter'] })
        ])
    })

    it('R-4.6.4 Alchemist pull: the Merchant board beside it; the last good waits for Done', async () => {
        const turn = await opened('alchemist', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'alchemist', other)
            setMarket(state, FullMarket)
        })
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['merchant', false],
            ['alchemist', true]
        ])
        expect(new Set(lit(session).map(({ board }) => board))).toEqual(new Set(['merchant']))
        await pressPiece(session, 'good:wood')
        await pressPiece(session, 'good:food')
        expect(lit(session)).toEqual([])
        expect(allSentBy(turn)).toEqual([])
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('alchemist', 'pull', { goods: ['wood', 'food'] })
        ])
    })
})

const alchemistPush: GuildArrange = (state, { seat }) => {
    setMaster(state, seat, 'alchemist')
    setCarts(state, AllCarts)
}

describe('S43 R-4.6.5, R-4.6-H4 an Alchemist push on the recipe strip', () => {
    it('R-4.6.5 what can be invented is lit on the Alchemist; a barrel’s markers land in every Knight row', async () => {
        const turn = await opened('alchemist', 'push', alchemistPush)
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['alchemist', 'knight'])
        expect(lit(session).map(({ id }) => id)).toEqual([
            'invention:ship',
            'invention:submersible',
            'invention:flying-machine',
            'invention:krud-barrel'
        ])
        await pressPiece(session, 'invention:krud-barrel')
        const rows = knightRows(session.gameState).length
        expect(pairOf(session).boards[1]?.landed.length).toBeGreaterThanOrEqual(rows)
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
    })

    it('R-4.6.5 a staged invention’s recipe leaves the carts on the grown board; Undo puts it back', async () => {
        const turn = await opened('alchemist', 'push', alchemistPush)
        const { session } = turn
        await pressPiece(session, 'invention:ship')
        expect(cartsHold(drawnOn(session, 'alchemist'))).toEqual({
            ...AllCarts,
            wood: AllCarts.wood - 2,
            food: AllCarts.food - 1
        })
        expect(cartsHold(session.gameState)).toEqual(AllCarts)
        await undo(session)
        expect(cartsHold(drawnOn(session, 'alchemist'))).toEqual(AllCarts)
    })

    it('R-4.6.5 one invention: Done sends it', async () => {
        const turn = await opened('alchemist', 'push', alchemistPush)
        await pressPiece(turn.session, 'invention:ship')
        await done(turn.session)
        expect(allSentBy(turn)).toEqual([
            guildAction('alchemist', 'push', { inventions: ['ship'] })
        ])
    })

    it('R-4.6-H4 two inventions, in press order, Done sends them so', async () => {
        const turn = await opened('alchemist', 'push', alchemistPush)
        await pressPiece(turn.session, 'invention:krud-barrel')
        await pressPiece(turn.session, 'invention:ship')
        expect(allSentBy(turn)).toEqual([])
        await done(turn.session)
        expect(allSentBy(turn)).toEqual([
            guildAction('alchemist', 'push', { inventions: ['krud-barrel', 'ship'] })
        ])
    })

    it('R-4.6.5 the third invention sends at its press', async () => {
        const turn = await opened('alchemist', 'push', alchemistPush)
        await pressPiece(turn.session, 'invention:ship')
        await pressPiece(turn.session, 'invention:krud-barrel')
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(turn.session, 'invention:krud-barrel')
        expect(allSentBy(turn)).toEqual([
            guildAction('alchemist', 'push', {
                inventions: ['ship', 'krud-barrel', 'krud-barrel']
            })
        ])
    })

    it('R-4.6.5 when nothing more is affordable, the last press sends', async () => {
        const turn = await opened('alchemist', 'push', (state, { seat }) => {
            setMaster(state, seat, 'alchemist')
            setCarts(state, { food: 2, wood: 2, iron: 2 })
        })
        await pressPiece(turn.session, 'invention:submersible')
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(turn.session, 'invention:ship')
        expect(allSentBy(turn)).toEqual([
            guildAction('alchemist', 'push', { inventions: ['submersible', 'ship'] })
        ])
    })
})

describe('R-4.6.5, R-X.2 a Noble push onto the rosary', () => {
    const noblePush: GuildArrange = (state, { seat }) => {
        setMaster(state, seat, 'noble')
        setScrolls(state, [R1C1, R1C2, R1C3])
    }

    it('R-4.6.5 the scroll seals lit; the first flip stages on the Monk board, the second sends at once', async () => {
        const turn = await opened('noble', 'push', noblePush)
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['noble', 'monk'])
        expect(lit(session).map(({ id }) => id)).toEqual([
            `scroll:${R1C1}`,
            `scroll:${R1C2}`,
            `scroll:${R1C3}`
        ])
        await pressPiece(session, `scroll:${R1C2}`)
        expect(allSentBy(turn)).toEqual([])
        expect(pairOf(session).boards[1]?.landed).toHaveLength(1)
        const rosary = pairOf(session).reward.pieces.find(({ kind }) => kind === 'rosary')
        expect(rosary).toBeDefined()
        await pressPiece(session, `scroll:${R1C3}`)
        expect(allSentBy(turn)).toEqual([
            guildAction('noble', 'push', { scrollSpaces: [R1C2, R1C3] })
        ])
        expect(session.undoableAction).toBeUndefined()
    })

    it('S62 Undo after the first flip takes it back', async () => {
        const turn = await opened('noble', 'push', noblePush)
        await pressPiece(turn.session, `scroll:${R1C1}`)
        await undo(turn.session)
        expect(pairOf(turn.session).boards[1]?.landed).toHaveLength(0)
        expect(lit(turn.session)).toHaveLength(3)
        expect(allSentBy(turn)).toEqual([])
    })
})

describe('R-4.6.4 a Noble pull from the Knight rows to the scrolls', () => {
    const noblePull: GuildArrange = (state, { seat, other }) => {
        setJourneyman(state, seat, 'noble', other)
        setRowMarkers(
            state,
            knightRows(state).map(() => 2)
        )
        setScrolls(state, [R1C1])
    }

    it('R-4.6.4 pick the marker, then its scroll space; the last needed press sends', async () => {
        const turn = await opened('noble', 'pull', noblePull)
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['knight', 'noble'])
        const rows = lit(session)
        expect(rows.length).toBeGreaterThan(1)
        expect(rows.every(({ id, board }) => id.startsWith('row:') && board === 'knight')).toBe(
            true
        )
        const [first, second] = rows
        assertExists(first, 'A first row')
        assertExists(second, 'A second row')
        await pressPiece(session, first.id)
        expect(lit(session).every(({ id }) => id.startsWith('scroll:'))).toBe(true)
        await pressPiece(session, `scroll:${R1C2}`)
        expect(lit(session).every(({ id }) => id.startsWith('row:'))).toBe(true)
        await pressPiece(session, second.id)
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(session, `scroll:${R2C1}`)
        expect(allSentBy(turn)).toEqual([
            guildAction('noble', 'pull', {
                knightRows: [first.id.replace('row:', ''), second.id.replace('row:', '')],
                scrollSpaces: [R1C2, R2C1]
            })
        ])
    })
})

describe('R-3.16 a lone guild: its completing press stages, Done sends', () => {
    it('R-4.6.5 a Noble push on a lone guild waits for Done after its second flip', async () => {
        const turn = await opened(
            'noble',
            'push',
            (state, { seat }) => {
                setMaster(state, seat, 'noble')
                setScrolls(state, [R1C1, R1C2])
                state.getPlayerState(seat).guildsUsed = [
                    'farmer',
                    'merchant',
                    'alchemist',
                    'knight',
                    'monk'
                ]
            },
            ['guild', 'move', 'tax']
        )
        const { session } = turn
        expect(session.guild.selection.guild?.source).toBe('auto')
        await pressPiece(session, `scroll:${R1C1}`)
        await pressPiece(session, `scroll:${R1C2}`)
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls).toMatchObject({ done: 'Done', doneReady: true })
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('noble', 'push', { scrollSpaces: [R1C1, R1C2] })
        ])
    })
})

describe('R-4.6.1 a pull sends no count', () => {
    it('R-4.6.4 a pull’s lines both counted, and no count in the Action', async () => {
        const turn = await opened('merchant', 'pull', merchantPull)
        await pressPiece(turn.session, 'good:iron')
        await pressPiece(turn.session, 'good:iron')
        await pressPiece(turn.session, 'good:wood')
        expect(countsOf(turn.session)).toEqual([])
        await done(turn.session)
        expect(allSentBy(turn)[0]).not.toHaveProperty('params.count')
    })
})

const R2C2 = 'guild.noble.scroll.r2c2'
const R3C1 = 'guild.noble.scroll.r3c1'

/** R-4.6.1 */
function countsOf(session: FeudumGameSession) {
    return pairOf(session).boards.flatMap(({ guild, counts }) =>
        counts ? [{ guild, ...counts }] : []
    )
}

async function pressCount(session: FeudumGameSession, count: 'rows' | 'columns'): Promise<void> {
    const [counts] = countsOf(session)
    const choice = counts?.choices.find((one) => one.count === count)
    assertExists(choice, `No ${count} choice on the boards`)
    await pressGrown(session, choice.press)
}

const pickedCounts = (session: FeudumGameSession) =>
    countsOf(session)[0]?.choices.map(({ count, lines, points }) => ({ count, lines, points }))

function rewardOf(session: FeudumGameSession) {
    return Object.fromEntries(pairOf(session).reward.pieces.map((piece) => [piece.kind, piece]))
}

const farmerPush =
    (barn: Parameters<typeof setBarn>[1]): GuildArrange =>
    (state, { seat }) => {
        setMaster(state, seat, 'farmer')
        setBarn(state, barn)
        setMarket(state, FullMarket)
    }

/** R-3.16 The seat has used every other guild this round, so the Farmer opens alone. */
const alone =
    (arrange: GuildArrange): GuildArrange =>
    (state, seats) => {
        arrange(state, seats)
        state.getPlayerState(seats.seat).guildsUsed = GuildIds.filter((id) => id !== 'farmer')
    }

describe('R-4.6.5 a Farmer push on the Farmer and Merchant boards', () => {
    it('R-3.16.1 the strip opens it on two boards, the barn lit', async () => {
        const { session } = await opened('farmer', 'push', farmerPush({ iron: 2, wood: 1 }))
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['farmer', true],
            ['merchant', false]
        ])
        expect(session.guildPanel?.stage).toBe('pair')
        expect(lit(session).map(({ id, board }) => [id, board])).toEqual([
            ['good:iron', 'farmer'],
            ['good:wood', 'farmer']
        ])
    })

    it('R-4.6.1 rows and columns that score alike: no pick; the last good sends, with no count', async () => {
        const turn = await opened('farmer', 'push', farmerPush({ iron: 3, wood: 1 }))
        const { session } = turn
        for (const good of ['iron', 'iron', 'wood']) {
            await pressPiece(session, `good:${good}`)
            expect(session.playedControls?.done).toBeUndefined()
        }
        expect(allSentBy(turn)).toEqual([])
        expect(drawnOn(session, 'farmer').guilds.farmer.barn).toMatchObject({ iron: 1, wood: 0 })
        expect(session.gameState.guilds.farmer.barn).toMatchObject({ iron: 3, wood: 1 })
        expect(countsOf(session)).toEqual([])
        await pressPiece(session, 'good:iron')
        expect(allSentBy(turn)).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood', 'iron'] })
        ])
        expect(allSentBy(turn)[0]).not.toHaveProperty('params.count')
    })

    it('R-4.6.1 on a lone guild, rows and columns that score alike: only the counted bins glow, the tab counts them, and Done sends no count', async () => {
        const turn = await opened('farmer', 'push', alone(farmerPush({ iron: 3, wood: 1 })))
        const { session } = turn
        for (const good of ['iron', 'iron', 'wood', 'iron']) {
            await pressPiece(session, `good:${good}`)
        }
        expect(allSentBy(turn)).toEqual([])
        expect(countsOf(session)).toEqual([])
        // R-4.6.1 Two bins full, or two columns: the logic counts the bins.
        const glowing = pairOf(session).boards[1]?.lines ?? []
        expect(glowing).toHaveLength(2)
        // On the print a bin runs down the board, a column across it.
        expect(glowing.filter(({ width, height }) => height > width)).toHaveLength(2)
        expect(rewardOf(session).lines).toEqual({ kind: 'lines', count: 2 })
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 5, high: 5 })
        expect(session.playedControls?.done).toBe('Done')
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood', 'iron'] })
        ])
        expect(allSentBy(turn)[0]).not.toHaveProperty('params.count')
    })

    it('S62 Undo before the send takes back the latest good, and sends nothing', async () => {
        const turn = await opened('farmer', 'push', farmerPush({ iron: 2, wood: 1 }))
        const { session } = turn
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:wood')
        await undo(session)
        expect(pairOf(session).boards[1]?.landed).toHaveLength(1)
        expect(allSentBy(turn)).toEqual([])
    })
})

describe('R-4.6.1 Rows or Columns, where the two score differently', () => {
    it('R-4.6.5 a Farmer push: both lines on the board with their values; the press sends its count', async () => {
        const turn = await opened('farmer', 'push', farmerPush({ iron: 2, wood: 1 }))
        const { session } = turn
        for (const good of ['iron', 'iron', 'wood']) {
            await pressPiece(session, `good:${good}`)
        }
        expect(countsOf(session)[0]?.guild).toBe('merchant')
        expect(pickedCounts(session)).toEqual([
            { count: 'rows', lines: 1, points: 4 },
            { count: 'columns', lines: 2, points: 5 }
        ])
        expect(countsOf(session)[0]?.picked).toBeUndefined()
        expect(session.playedControls?.done).toBeUndefined()
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 4, high: 5 })
        await pressCount(session, 'columns')
        expect(allSentBy(turn)).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood'], count: 'columns' })
        ])
    })

    it('R-4.6-H5 the pick waits for a move the logic takes: none while a good that fits is owed', async () => {
        const turn = await opened('farmer', 'push', farmerPush({ iron: 2, wood: 1 }))
        const { session } = turn
        for (const good of ['iron', 'iron']) {
            await pressPiece(session, `good:${good}`)
            // R-4.6-H5 Short of the goods that fit, the logic refuses it: no pick on any board.
            expect(countsOf(session)).toEqual([])
            const { vp } = rewardOf(session)
            expect(vp?.kind === 'vp' && vp.low === vp.high).toBe(true)
            expect(session.playedControls?.done).toBeUndefined()
        }
        await pressPiece(session, 'good:wood')
        expect(pickedCounts(session)).toEqual([
            { count: 'rows', lines: 1, points: 4 },
            { count: 'columns', lines: 2, points: 5 }
        ])
        expect(allSentBy(turn)).toEqual([])
    })

    it('S62 on a lone guild the pick stages, the tab counts its line, Undo takes it back alone, and Done sends', async () => {
        const turn = await opened('farmer', 'push', alone(farmerPush({ iron: 2, wood: 1 })))
        const { session } = turn
        for (const good of ['iron', 'iron', 'wood']) {
            await pressPiece(session, `good:${good}`)
        }
        await pressCount(session, 'rows')
        expect(countsOf(session)[0]?.picked).toBe('rows')
        await undo(session)
        expect(countsOf(session)[0]?.picked).toBeUndefined()
        expect(pairOf(session).boards[1]?.landed).toHaveLength(3)
        expect(session.playedControls?.done).toBeUndefined()
        await pressCount(session, 'columns')
        expect(countsOf(session)[0]?.picked).toBe('columns')
        expect(rewardOf(session).lines).toEqual({ kind: 'lines', count: 2 })
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 5, high: 5 })
        expect(pairOf(session).boards[1]?.lines).toHaveLength(2)
        expect(allSentBy(turn)).toEqual([])
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood'], count: 'columns' })
        ])
    })
})

describe('R-4.6.5, R-4.6-H9 a Knight push from the Knight rows to the scrolls', () => {
    const knightPush =
        (scrolls: Parameters<typeof setScrolls>[1]): GuildArrange =>
        (state, { seat }) => {
            setMaster(state, seat, 'knight')
            setRowMarkers(
                state,
                knightRows(state).map(() => 2)
            )
            setScrolls(state, scrolls)
        }

    it('R-4.6-H9 two rows to two spaces, paired in press order; the last needed press sends, no count', async () => {
        const turn = await opened('knight', 'push', knightPush([R1C1, R1C3, R2C2, R3C1]))
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['knight', true],
            ['noble', false]
        ])
        const rows = lit(session)
        expect(rows.every(({ id, board }) => id.startsWith('row:') && board === 'knight')).toBe(
            true
        )
        const [first, second] = rows
        assertExists(first, 'A first row')
        assertExists(second, 'A second row')
        await pressPiece(session, first.id)
        expect(lit(session).map(({ id }) => id)).toEqual([`scroll:${R1C2}`, `scroll:${R2C1}`])
        await pressPiece(session, `scroll:${R2C1}`)
        expect(lit(session).every(({ id }) => id.startsWith('row:'))).toBe(true)
        expect(session.playedControls?.done).toBe('Done')
        await pressPiece(session, second.id)
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(session, `scroll:${R1C2}`)
        expect(allSentBy(turn)).toEqual([
            guildAction('knight', 'push', {
                knightRows: [first.id.replace('row:', ''), second.id.replace('row:', '')],
                scrollSpaces: [R2C1, R1C2]
            })
        ])
    })

    it('R-4.6.1 a line that scores alone: the pick, then Done sends its count', async () => {
        const turn = await opened('knight', 'push', knightPush([R1C1, R1C3, R2C2]))
        const { session } = turn
        const [first] = lit(session)
        assertExists(first, 'A row')
        await pressPiece(session, first.id)
        await pressPiece(session, `scroll:${R2C1}`)
        expect(countsOf(session)[0]?.guild).toBe('noble')
        // The columns of the scrolls lie flat on the upright board.
        expect(pickedCounts(session)).toEqual([
            { count: 'columns', lines: 0, points: 0 },
            { count: 'rows', lines: 1, points: 4 }
        ])
        expect(countsOf(session)[0]?.choices.map(({ across }) => across)).toEqual([true, false])
        expect(session.playedControls?.done).toBeUndefined()
        await pressCount(session, 'rows')
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('knight', 'push', {
                knightRows: [first.id.replace('row:', '')],
                scrollSpaces: [R2C1],
                count: 'rows'
            })
        ])
    })

    it('R-4.6-H9 the pick waits for a move the logic takes: none while a row waits for its space', async () => {
        const turn = await opened('knight', 'push', knightPush([R1C1, R1C3, R2C2]))
        const { session } = turn
        const first = lit(session)[0]
        assertExists(first, 'A row')
        await pressPiece(session, first.id)
        await pressPiece(session, `scroll:${R2C1}`)
        expect(countsOf(session)).toHaveLength(1)
        const second = lit(session)[0]
        assertExists(second, 'A second row')
        await pressPiece(session, second.id)
        // R-4.6-H9 An unpaired row is refused by the logic: no pick while the spaces are lit.
        expect(lit(session).every(({ id }) => id.startsWith('scroll:'))).toBe(true)
        expect(countsOf(session)).toEqual([])
        await pressPiece(session, `scroll:${R3C1}`)
        expect(countsOf(session)).toHaveLength(1)
        expect(allSentBy(turn)).toEqual([])
    })

    it('R-4.6.1 a new pair takes the picked count back: no count until it is picked again', async () => {
        const turn = await opened('knight', 'push', knightPush([R1C1, R1C3, R2C2]))
        const { session } = turn
        const first = lit(session)[0]
        assertExists(first, 'A row')
        await pressPiece(session, first.id)
        await pressPiece(session, `scroll:${R2C1}`)
        await pressCount(session, 'rows')
        expect(countsOf(session)[0]?.picked).toBe('rows')
        const second = lit(session)[0]
        assertExists(second, 'A second row')
        await pressPiece(session, second.id)
        await pressPiece(session, `scroll:${R3C1}`)
        expect(countsOf(session)[0]?.picked).toBeUndefined()
        expect(session.guild.selection).not.toHaveProperty('count')
        expect(session.playedControls?.done).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
        await pressCount(session, 'columns')
        await done(session)
        expect(allSentBy(turn)).toEqual([
            guildAction('knight', 'push', {
                knightRows: [first.id.replace('row:', ''), second.id.replace('row:', '')],
                scrollSpaces: [R2C1, R3C1],
                count: 'columns'
            })
        ])
    })

    it('R-4.6.5 with nothing more to move, the line’s press is the last needed press and sends', async () => {
        const turn = await opened('knight', 'push', knightPush([R1C1, R1C3, R2C2]))
        const { session } = turn
        const picked: string[] = []
        for (const spaceId of [R2C1, R3C1, R1C2]) {
            const row = lit(session)[0]
            assertExists(row, 'A row with a marker')
            picked.push(row.id.replace('row:', ''))
            await pressPiece(session, row.id)
            await pressPiece(session, `scroll:${spaceId}`)
        }
        expect(lit(session)).toEqual([])
        expect(pickedCounts(session)).toEqual([
            { count: 'columns', lines: 2, points: 5 },
            { count: 'rows', lines: 3, points: 6 }
        ])
        expect(allSentBy(turn)).toEqual([])
        await pressCount(session, 'columns')
        expect(allSentBy(turn)).toEqual([
            guildAction('knight', 'push', {
                knightRows: picked,
                scrollSpaces: [R2C1, R3C1, R1C2],
                count: 'columns'
            })
        ])
    })
})

describe('R-4.6.4 a Knight pull: one invention from the Alchemist’s carts', () => {
    const knightPull: GuildArrange = (state, { seat, other }) => {
        setJourneyman(state, seat, 'knight', other)
        setCarts(state, AllCarts)
    }

    it('R-4.6.4 what can be invented is lit on the Alchemist board; its press sends it', async () => {
        const turn = await opened('knight', 'pull', knightPull)
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['alchemist', false],
            ['knight', true]
        ])
        const pieces = lit(session)
        expect(pieces.length).toBeGreaterThan(1)
        expect(
            pieces.every(({ id, board }) => id.startsWith('invention:') && board === 'alchemist')
        ).toBe(true)
        expect(pairOf(session).most).toBe(1)
        await pressPiece(session, 'invention:ship')
        expect(allSentBy(turn)).toEqual([guildAction('knight', 'pull', { inventions: ['ship'] })])
    })

    it('R-4.6.4 on a lone guild the invention stages, its recipe off the carts, and Done sends it', async () => {
        const turn = await opened(
            'knight',
            'pull',
            (state, seats) => {
                knightPull(state, seats)
                state.getPlayerState(seats.seat).guildsUsed = [
                    'farmer',
                    'merchant',
                    'alchemist',
                    'noble',
                    'monk'
                ]
            },
            ['guild', 'move', 'tax']
        )
        const { session } = turn
        await pressPiece(session, 'invention:ship')
        expect(allSentBy(turn)).toEqual([])
        expect(cartsHold(drawnOn(session, 'alchemist'))).toMatchObject({ wood: 1, food: 2 })
        expect(cartsHold(session.gameState)).toMatchObject({ wood: 3, food: 3 })
        await done(session)
        expect(allSentBy(turn)).toEqual([guildAction('knight', 'pull', { inventions: ['ship'] })])
    })
})

describe('R-4.6.4, R-X.2 a Monk pull: one seal flipped from the scrolls', () => {
    it('R-4.6.4 the scroll seals lit on the Noble board; a press flips it at once, with no Undo after', async () => {
        const turn = await opened('monk', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'monk', other)
            setScrolls(state, [R1C1, R1C2])
        })
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['noble', false],
            ['monk', true]
        ])
        expect(lit(session).map(({ id, board }) => [id, board])).toEqual([
            [`scroll:${R1C1}`, 'noble'],
            [`scroll:${R1C2}`, 'noble']
        ])
        await pressPiece(session, `scroll:${R1C2}`)
        const sent = allSentBy(turn)
        expect(sent).toEqual([guildAction('monk', 'pull', { scrollSpaces: [R1C2] })])
        expect(session.undoableAction).toBeUndefined()
    })
})

describe('R-4.6.4 a pull’s writ is a range where its low case keeps none', () => {
    it('R-4.6.4 two beads that score alike: the writ is certain, as before', async () => {
        const { session } = await opened('farmer', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'farmer', other)
            setBeads(state, { rosary: [4, 4], chickens: [2] })
        })
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 3, high: 3 })
        expect(rewardOf(session).writ).toEqual({ kind: 'writ', low: 1, high: 1 })
        expect(pairOf(session).reward.label).toContain('keep 1 writ')
    })

    it('R-4.6.4 a Monk pull whose lowest flip reaches nothing: the writ 0 to 1', async () => {
        const { session } = await opened('monk', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'monk', other)
            setBeads(state, { rosary: [4, 4], chickens: [] })
            setScrolls(state, [R1C1, R1C2])
        })
        const { vp } = rewardOf(session)
        expect(vp?.kind === 'vp' && vp.low === 0 && vp.high > 0).toBe(true)
        expect(rewardOf(session).writ).toEqual({ kind: 'writ', low: 0, high: 1 })
    })
})

describe('R-4.6-H2 a bead draw: the Farmer pull and the Monk push', () => {
    it('R-4.6.4 a Farmer pull: the rosary’s two beads lit as one on the Monk board; its press draws at once', async () => {
        const turn = await opened('farmer', 'pull', (state, { seat, other }) => {
            setJourneyman(state, seat, 'farmer', other)
            setBeads(state, { rosary: [5, 2], chickens: [2] })
        })
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['monk', false],
            ['farmer', true]
        ])
        expect(lit(session).map(({ id, board }) => [id, board])).toEqual([['beads', 'monk']])
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 0, high: 3 })
        // R-4.6.4 The low bead reaches nothing and keeps no writ.
        expect(rewardOf(session).writ).toEqual({ kind: 'writ', low: 0, high: 1 })
        expect(pairOf(session).reward.label).toContain('keep 0 to 1 writ')
        await pressPiece(session, 'beads')
        const sent = allSentBy(turn)
        expect(sent).toEqual([guildAction('farmer', 'pull', {})])
        expect(session.undoableAction).toBeUndefined()
    })

    it('R-4.6.5 a Monk push: the same draw onto the Farmer’s chickens', async () => {
        const turn = await opened('monk', 'push', (state, { seat }) => {
            setMaster(state, seat, 'monk')
            setBeads(state, { rosary: [5, 2], chickens: [] })
            // A market trade open too, so the Monk is picked, not the only guild lit.
            setMarket(state, FullMarket)
        })
        const { session } = turn
        expect(pairOf(session).boards.map(({ guild, picked }) => [guild, picked])).toEqual([
            ['monk', true],
            ['farmer', false]
        ])
        expect(lit(session).map(({ id, board }) => [id, board])).toEqual([['beads', 'monk']])
        await pressPiece(session, 'beads')
        const sent = allSentBy(turn)
        expect(sent).toEqual([guildAction('monk', 'push', {})])
    })

    it('R-3.16 on a lone guild the draw stages, and Done sends it', async () => {
        const turn = await opened(
            'monk',
            'push',
            (state, { seat }) => {
                setMaster(state, seat, 'monk')
                setBeads(state, { rosary: [5, 2], chickens: [] })
                state.getPlayerState(seat).guildsUsed = [
                    'farmer',
                    'merchant',
                    'alchemist',
                    'knight',
                    'noble'
                ]
            },
            ['guild', 'move', 'tax']
        )
        const { session } = turn
        await pressPiece(session, 'beads')
        expect(allSentBy(turn)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        await done(session)
        expect(allSentBy(turn)).toEqual([guildAction('monk', 'push', {})])
    })
})
