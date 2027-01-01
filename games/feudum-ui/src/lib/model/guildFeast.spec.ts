import {
    giveTile,
    setBarn,
    setBeads,
    setJourneyman,
    setMarket,
    setMaster,
    setPawns,
    setScrolls,
    setShillings,
    StandingSpace
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    type GuildId,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { type GuildArrange, type GuildTable, guildTable } from '$lib/testing/guildTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    allSentBy,
    grownOf,
    pressGrown,
    pressTile,
    tilePays,
    tilesGlowing,
    tilesOf,
    undo
} from '$lib/testing/sessionSteps.js'
import { guildTarget, spaceTarget, type BoardTarget } from './boardOffer.js'
import type { GuildPairView, PairPiece, RewardPiece } from './guildPair.js'
import type { FeudumGameSession } from './session.svelte.js'

const SecondSpace: SpaceId = 'space.desert.1'
const FirstSpace: SpaceId = 'space.forest.1'
const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'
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

/** R-3.16.3 No shillings, so no guild's trade lights beside what is tested. */
function barrelSulfur(state: HydratedFeudumGameState, seat: string): void {
    state.supply.haversack.sulfur -= 1
    state.getPlayerState(seat).barrel = 1
    setShillings(state, seat, 0)
}

function moveOne(state: HydratedFeudumGameState, playerId: string, spaceId: SpaceId): void {
    const pawn = state.getPlayerState(playerId).pawns.find((one) => one.spaceId !== undefined)
    assertExists(pawn, `${playerId} has a pawn on the board`)
    pawn.spaceId = spaceId
}

function moveAll(state: HydratedFeudumGameState, playerId: string, spaceId: SpaceId): void {
    for (const pawn of state.getPlayerState(playerId).pawns) {
        if (pawn.spaceId !== undefined) {
            pawn.spaceId = spaceId
        }
    }
}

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

function litTargets(session: FeudumGameSession): readonly BoardTarget[] {
    return (session.guild.pick?.targets ?? [])
        .filter((target) => !('unlit' in target && target.unlit))
        .map(({ target }) => target)
        .toSorted()
}

function pairOf(session: FeudumGameSession): GuildPairView {
    const { pair } = grownOf(session)
    assertExists(pair, 'A pull or a push stands on its two boards')
    return pair
}

function lit(session: FeudumGameSession): readonly PairPiece[] {
    return pairOf(session).boards.flatMap(({ pieces }) =>
        pieces.filter(({ role }) => role === 'lit')
    )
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

async function pressStrip(session: FeudumGameSession, fn: 'pull' | 'push'): Promise<void> {
    const open = grownOf(session).opens.find((one) => one.fn === fn)
    assertExists(open, `The grown board opens no ${fn}`)
    await pressGrown(session, open.press)
}

async function done(session: FeudumGameSession): Promise<void> {
    await session.pressPlayedDone()
    flushSync()
    await settled(session)
}

function rewardOf(session: FeudumGameSession): Partial<Record<RewardPiece['kind'], RewardPiece>> {
    return Object.fromEntries(pairOf(session).reward.pieces.map((piece) => [piece.kind, piece]))
}

function lightsContext({ session, seat }: GuildTable) {
    return {
        state: session.gameState,
        playerId: seat,
        nameOf: (id: string) => session.getPlayerName(id),
        input: {},
        cardManual: false
    }
}

const feast = (
    spaceId: SpaceId,
    opponentId: string,
    guildId: GuildId,
    params: Record<string, unknown>
) => expect.objectContaining({ type: ActionType.Feast, spaceId, opponentId, guildId, params })

/**
 * R-3.16.3 The Merchant's journeyman shares its space with the Farmer's and the Merchant's masters:
 * a feast on either push, beside its own pull.
 */
const twoFeasts: GuildArrange = (state, { seat, other, third }) => {
    setJourneyman(state, seat, 'merchant', third)
    setMaster(state, other, 'farmer')
    setBarn(state, { iron: 2, wood: 1 })
    setMarket(state, FullMarket)
    barrelSulfur(state, seat)
}

describe('S47 R-3.16, R-3.16.3 one Guild pick for the seat’s functions and the feasts', () => {
    it('R-3.16.3 the card asks no mode; its boards and the feasts’ light together, with the meeting space', async () => {
        const { session, other, third } = await table(twoFeasts)
        pickCard(session)
        expect(session.turnPanel?.modes).toEqual([])
        expect(litTargets(session)).toEqual(
            [guildTarget('farmer'), guildTarget('merchant'), spaceTarget(StandingSpace)].toSorted()
        )
        const space = session.guild.pick?.targets.find(
            ({ target }) => target === spaceTarget(StandingSpace)
        )
        const [note, ...rest] = space?.notes ?? []
        expect(rest).toEqual([])
        const guests = note?.art?.flatMap((art) => (art.kind === 'marker' ? [art.playerId] : []))
        expect(guests?.toSorted()).toEqual([other, third].toSorted())
        expect(note?.art).toHaveLength(3)
        expect(note?.art?.at(-1)).toEqual({ kind: 'barrel', holds: 'sulfur' })
        const named = guests?.map((id) => session.getPlayerName(id ?? '')).join(' or ')
        expect(note?.label).toBe(`Feast with ${named}, 1 barrel sulfur`)
    })

    it('R-3.16.3 the grown board lights the seat’s own strip beside the other seat’s, with its feast', async () => {
        const { session, third } = await table(twoFeasts)
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        expect(
            grownOf(session).opens.map(({ fn, feast: on }) => [fn, on?.opponentId ?? 'own'])
        ).toEqual([
            ['pull', 'own'],
            ['push', third]
        ])
    })

    it('R-3.16.3 a good staged of the seat’s own trade darkens the feast’s strip, its tab’s room kept', async () => {
        const { session } = await table((state, seats) => {
            twoFeasts(state, seats)
            setShillings(state, seats.seat, 7)
        })
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        expect(grownOf(session).feasts).toBe(true)
        const good = grownOf(session).trade?.pieces.find((piece) => piece.press)
        assertExists(good?.press, 'A good is for sale')
        await pressGrown(session, good.press)
        expect(grownOf(session).opens).toEqual([])
        expect(grownOf(session).feasts).toBe(true)
    })

    it('R-3.16.3 the feast’s strip opens its push on the two boards; Undo, then the last good sends one Feast', async () => {
        const turn = await table(twoFeasts)
        const { session, third } = turn
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        await pressStrip(session, 'push')
        expect(pairOf(session).fn).toBe('push')
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['merchant', 'alchemist'])
        expect(session.guildPanel).not.toHaveProperty('bench')
        // R-4.6.5
        for (const good of ['wood', 'wood', 'iron'] as const) {
            await pressPiece(session, `good:${good}`)
        }
        await undo(session)
        expect(session.guild.value('picks')).toHaveLength(2)
        await pressPiece(session, 'good:food')
        expect(allSentBy(turn)).toEqual([])
        await pressPiece(session, 'good:food')
        expect(allSentBy(turn)).toEqual([
            feast(StandingSpace, third, 'merchant', { goods: ['wood', 'wood', 'food', 'food'] })
        ])
    })

    it('R-3.16.3 a space press narrows the boards to its feasts; the seat still presses a board', async () => {
        const { session, third } = await table(twoFeasts)
        pickCard(session)
        await pressTarget(session, spaceTarget(StandingSpace))
        expect(session.guild.value('feastSpace')).toBe(StandingSpace)
        expect(session.guild.grown).toBeUndefined()
        expect(litTargets(session).filter((target) => target.startsWith('guild:'))).toEqual([
            guildTarget('farmer'),
            guildTarget('merchant')
        ])
        await pressTarget(session, guildTarget('merchant'))
        expect(pairOf(session).fn).toBe('push')
        expect(session.guild.value('feastOf')).toEqual({ opponentId: third, guildId: 'merchant' })
    })

    it('R-3.16.2 a guild used this round lights for neither its own functions nor a feast', async () => {
        const { session } = await table((state, seats) => {
            twoFeasts(state, seats)
            state.getPlayerState(seats.seat).guildsUsed = ['merchant']
        })
        pickCard(session)
        // The Farmer alone is lit, so it is picked for the seat.
        expect(session.guild.entry('guild')).toEqual({ value: 'farmer', source: 'auto' })
        expect(pairOf(session).guild).toBe('farmer')
        expect(litTargets(session)).toEqual([])
    })

    it('S48 R-4.3-H3 an empty barrel and no tile light no feast', async () => {
        const turn = await table((state, seats) => {
            twoFeasts(state, seats)
            state.getPlayerState(seats.seat).barrel = 0
            state.supply.haversack.sulfur += 1
        })
        const { session } = turn
        pickCard(session)
        // The Merchant alone is lit, for the seat's own pull.
        expect(session.guild.entry('guild')).toEqual({ value: 'merchant', source: 'auto' })
        expect(session.guild.value('feastOf')).toBeUndefined()
        expect(pairOf(session).fn).toBe('pull')
        expect(session.guild.lightsOpening(lightsContext(turn))).toEqual([guildTarget('merchant')])
    })
})

/** R-4.3-H3 */
const emptied =
    (arrange: GuildArrange, tiles = 1): GuildArrange =>
    (state, seats) => {
        arrange(state, seats)
        state.getPlayerState(seats.seat).barrel = 0
        state.supply.haversack.sulfur += 1
        for (let given = 0; given < tiles; given += 1) {
            giveTile(state, seats.seat)
        }
    }

const noteAt = (session: FeudumGameSession, spaceId: SpaceId) =>
    session.guild.pick?.targets.find(({ target }) => target === spaceTarget(spaceId))?.notes?.[0]

describe('R-3.16.3, R-4.3-H3 a feast short of its barrel’s sulfur, with a tile', () => {
    it('the space’s barrel is ringed, and its press asks: the tiles glow and every board is dark', async () => {
        const { session } = await table(emptied(twoFeasts, 2))
        pickCard(session)
        expect(tilesGlowing(session)).toEqual([])
        expect(session.guild.value('feastOf')).toBeUndefined()
        await pressTarget(session, spaceTarget(StandingSpace))
        expect(noteAt(session, StandingSpace)?.art).toContainEqual({
            kind: 'barrel',
            holds: 'sulfur',
            short: true
        })
        expect(noteAt(session, StandingSpace)?.label).toMatch(/, 1 barrel sulfur, short$/)
        expect(litTargets(session).filter((target) => target.startsWith('guild:'))).toEqual([])
        expect(session.guild.grown).toBeUndefined()
        expect(tilesGlowing(session)).toEqual(tilesOf(session))
    })

    it('one tile pays, no other can, and the space’s two feasts light their boards', async () => {
        const turn = await table(emptied(twoFeasts, 2))
        const { session, third } = turn
        const [tileId, spare] = tilesOf(session)
        pickCard(session)
        await pressTarget(session, spaceTarget(StandingSpace))
        await pressTile(session, tileId)
        expect(tilePays(session, tileId)?.brings).toBe('sulfur')
        expect(tilePays(session, spare)).toBeUndefined()
        expect(noteAt(session, StandingSpace)).toBeUndefined()
        expect(litTargets(session).filter((target) => target.startsWith('guild:'))).toEqual([
            guildTarget('farmer'),
            guildTarget('merchant')
        ])
        await pressTarget(session, guildTarget('merchant'))
        for (const good of ['wood', 'wood', 'food', 'food'] as const) {
            expect(allSentBy(turn)).toEqual([])
            await pressPiece(session, `good:${good}`)
        }
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                spaceId: StandingSpace,
                opponentId: third,
                guildId: 'merchant',
                wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
            })
        ])
    })

    it('Undo and a press on the tile that paid each take the sulfur back, and the space still asks', async () => {
        const turn = await table(emptied(twoFeasts))
        const { session } = turn
        const [tileId] = tilesOf(session)
        pickCard(session)
        await pressTarget(session, spaceTarget(StandingSpace))
        for (const back of [() => undo(session), () => pressTile(session, tileId)]) {
            await pressTile(session, tileId)
            expect(tilePays(session, tileId)?.brings).toBe('sulfur')
            await back()
            expect(tilePays(session, tileId)?.brings).toBeUndefined()
            expect(tilesGlowing(session)).toEqual([tileId])
            expect(session.guild.value('feastSpace')).toBe(StandingSpace)
        }
        await undo(session)
        expect(session.guild.value('feastSpace')).toBeUndefined()
        expect(tilesGlowing(session)).toEqual([])
        expect(allSentBy(turn)).toEqual([])
    })

    it('beside the seat’s own strip the feast’s stands short; its press asks at the space', async () => {
        const { session } = await table(emptied(twoFeasts))
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        const feast = grownOf(session).opens.find((open) => open.feast)
        assertExists(feast, 'The other seat’s strip')
        expect(feast.feast).toMatchObject({ short: true })
        expect(feast.label).toMatch(/, 1 barrel sulfur, short$/)
        await pressGrown(session, feast.press)
        expect(session.guild.grown).toBeUndefined()
        expect(session.guild.value('feastSpace')).toBe(StandingSpace)
        expect(tilesGlowing(session)).toEqual(tilesOf(session))
    })

    it('a board the seat can only feast on asks at the space, on its press', async () => {
        const { session } = await table(emptied(twoFeasts))
        pickCard(session)
        await pressTarget(session, guildTarget('farmer'))
        expect(session.guild.grown).toBeUndefined()
        expect(session.guild.value('feastSpace')).toBe(StandingSpace)
        expect(tilesGlowing(session)).toEqual(tilesOf(session))
    })

    it('with nothing of its own open no board is lit, nor any feast opened, until the tile pays', async () => {
        const { session } = await table(emptied(monkOnly))
        const [tileId] = tilesOf(session)
        pickCard(session)
        expect(litTargets(session).filter((target) => target.startsWith('guild:'))).toEqual([])
        expect(litTargets(session)).toEqual([spaceTarget(StandingSpace)])
        expect(session.guild.grown).toBeUndefined()
        await pressTarget(session, spaceTarget(StandingSpace))
        await pressTile(session, tileId)
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['noble', 'monk'])
    })

    it('another space pressed once a tile has paid keeps its sulfur, and that space asks for none', async () => {
        const turn = await table((state, seats) => {
            emptied(twoFeasts)(state, seats)
            for (const playerId of [seats.seat, seats.third]) {
                moveOne(state, playerId, FirstSpace)
            }
        })
        const { session, third } = turn
        const [tileId] = tilesOf(session)
        pickCard(session)
        expect(noteAt(session, FirstSpace)?.label).toMatch(/, short$/)
        await pressTarget(session, spaceTarget(StandingSpace))
        await pressTile(session, tileId)
        expect(noteAt(session, FirstSpace)?.label).toMatch(/, 1 barrel sulfur$/)
        await pressTarget(session, spaceTarget(FirstSpace))
        expect(tilePays(session, tileId)?.brings).toBe('sulfur')
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['merchant', 'alchemist'])
        for (const good of ['wood', 'wood', 'food', 'food'] as const) {
            await pressPiece(session, `good:${good}`)
        }
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                spaceId: FirstSpace,
                opponentId: third,
                wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
            })
        ])
    })

    it('with no board lit while the barrel is empty, the view still knows every meeting space, the one asked at first', async () => {
        const { session } = await table((state, seats) => {
            emptied(twoFeasts)(state, seats)
            for (const playerId of [seats.seat, seats.third]) {
                moveOne(state, playerId, FirstSpace)
            }
        })
        pickCard(session)
        const spaces = [FirstSpace, StandingSpace].map((space) => spaceTarget(space))
        expect(session.guildMeets?.boxes(1)).toHaveLength(2)
        for (const [space, other] of [spaces, spaces.toReversed()]) {
            await pressTarget(session, space)
            expect(litTargets(session).filter((target) => target.startsWith('guild:'))).toEqual([])
            expect(session.guildMeets?.key).toBe([space, '|', space, other].join(' '))
        }
    })

    it('R-3.15 the card replayed by Repeat: the tile pays, and one Feast goes as the repeat', async () => {
        const built = await fixtureNamed('repeat-guild-short-feast').build()
        host = built.host
        const session = await built.host.openSeat(built.seat)
        const [, tileId] = tilesOf(session)
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('guild')
        flushSync()
        await pressTarget(session, spaceTarget('space.desert.3'))
        await pressTile(session, tileId)
        for (const good of ['sulfur', 'sulfur', 'food', 'food'] as const) {
            await pressPiece(session, `good:${good}`)
        }
        expect(built.host.sent.get(built.seat)).toEqual([
            expect.objectContaining({
                type: ActionType.Feast,
                asRepeat: 'repeat',
                wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
            })
        ])
    })

    it('with no sulfur in the haversack for the tile to bring, no space lights', async () => {
        const { session } = await table((state, seats) => {
            emptied(monkOnly)(state, seats)
            state.supply.haversack.sulfur = 0
        })
        pickCard(session)
        expect(litTargets(session)).toEqual([])
        expect(tilesGlowing(session)).toEqual([])
    })
})

/** R-3.16.3 The seat's pawn meets only the Monk's journeyman, and holds nothing open itself. */
const monkOnly: GuildArrange = (state, { seat, other, third }) => {
    setPawns(state, seat, ['knight'])
    setJourneyman(state, other, 'monk', third)
    moveAll(state, third, SecondSpace)
    setScrolls(state, [R1C1, R1C2])
    barrelSulfur(state, seat)
}

describe('R-3.16.3 a guild the seat can only feast in', () => {
    it('R-3.16.3 lights alone and, with one feast there, opens it without a press; its seal’s press sends it', async () => {
        const turn = await table(monkOnly)
        const { session, other } = turn
        pickCard(session)
        expect(session.guild.lightsOpening(lightsContext(turn))).toEqual([
            guildTarget('monk'),
            spaceTarget(StandingSpace)
        ])
        expect(session.guild.entry('guild')).toEqual({ value: 'monk', source: 'auto' })
        expect(session.guild.entry('feastOf')).toEqual({
            value: { opponentId: other, guildId: 'monk' },
            source: 'auto'
        })
        expect(pairOf(session).fn).toBe('pull')
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['noble', 'monk'])
        expect(session.playedControls).not.toHaveProperty('done')
        await pressPiece(session, `scroll:${R1C2}`)
        expect(allSentBy(turn)).toEqual([
            feast(StandingSpace, other, 'monk', { scrollSpaces: [R1C2] })
        ])
    })

    it('R-3.16.3 a lone feast offered at two spaces opens without a press, lights no space, and sends the first', async () => {
        const turn = await table((state, seats) => {
            monkOnly(state, seats)
            moveOne(state, seats.seat, FirstSpace)
            moveOne(state, seats.other, FirstSpace)
        })
        const { session, other } = turn
        pickCard(session)
        expect(pairOf(session).boards.map(({ guild }) => guild)).toEqual(['noble', 'monk'])
        expect(litTargets(session)).toEqual([])
        await pressPiece(session, `scroll:${R1C2}`)
        expect(allSentBy(turn)).toEqual([
            feast(FirstSpace, other, 'monk', { scrollSpaces: [R1C2] })
        ])
    })

    it('R-3.16.3 a lone seal waits lit for its press, with no Done, and the press sends', async () => {
        const turn = await table((state, seats) => {
            monkOnly(state, seats)
            setScrolls(state, [R1C1])
        })
        const { session, other } = turn
        pickCard(session)
        expect(lit(session).map(({ id }) => id)).toEqual([`scroll:${R1C1}`])
        expect(session.guild.value('picks')).toBeUndefined()
        expect(session.playedControls).not.toHaveProperty('done')
        await pressPiece(session, `scroll:${R1C1}`)
        expect(allSentBy(turn)).toEqual([
            feast(StandingSpace, other, 'monk', { scrollSpaces: [R1C1] })
        ])
    })

    it('R-3.16-H1 a pull feast keeps its writ as a range, then the feast’s +3, and no reeve', async () => {
        const { session } = await table((state, seats) => {
            monkOnly(state, seats)
            setBeads(state, { rosary: [4, 4], chickens: [] })
        })
        pickCard(session)
        const pieces = pairOf(session).reward.pieces.map(({ kind }) => kind)
        expect(pieces).toEqual(['rosary', 'vp', 'writ', 'feast'])
        expect(rewardOf(session).writ).toEqual({ kind: 'writ', low: 0, high: 1 })
        expect(rewardOf(session).feast).toEqual({ kind: 'feast', vp: 3 })
    })
})

/** R-3.16.3 Whose pull it is, the other seat's or the seat's own, is all that differs. */
const goodsPull =
    (guildId: 'merchant' | 'alchemist', whose: 'feast' | 'own'): GuildArrange =>
    (state, { seat, other, third }) => {
        setPawns(state, seat, ['knight'])
        setJourneyman(state, whose === 'own' ? seat : other, guildId, third)
        moveAll(state, third, SecondSpace)
        setBarn(state, { iron: 2, wood: 2, food: 2 })
        setMarket(state, FullMarket)
        barrelSulfur(state, seat)
    }

describe('R-3.16.3 a feast ends by itself, a pull of goods too', () => {
    async function pressGoods(turn: GuildTable): Promise<number> {
        const { session } = turn
        let pressed = 0
        while (allSentBy(turn).length === 0) {
            const good = lit(session).find(({ press }) => press)
            if (!good || pressed > 6) {
                break
            }
            expect(session.playedControls).not.toHaveProperty('done')
            await pressPiece(session, good.id)
            pressed += 1
        }
        return pressed
    }

    it.each(['merchant', 'alchemist'] as const)(
        '%s: the last good sends the feast, once',
        async (guildId) => {
            const turn = await table(goodsPull(guildId, 'feast'))
            const { session, other } = turn
            pickCard(session)
            expect(pairOf(session).fn).toBe('pull')
            const { most } = pairOf(session)
            expect(await pressGoods(turn)).toBe(most)
            expect(allSentBy(turn)).toEqual([
                expect.objectContaining({ type: ActionType.Feast, opponentId: other, guildId })
            ])
            expect(session.guild.grown).toBeUndefined()
        }
    )

    it.each(['merchant', 'alchemist'] as const)(
        '%s: the seat’s own still waits for Done',
        async (guildId) => {
            const turn = await table(goodsPull(guildId, 'own'))
            const { session } = turn
            pickCard(session)
            if (!session.guild.grown) {
                await pressTarget(session, guildTarget(guildId))
            }
            if (!grownOf(session).pair) {
                await pressStrip(session, 'pull')
            }
            await pressGoods(turn)
            expect(allSentBy(turn)).toEqual([])
            expect(session.playedControls).toMatchObject({ done: 'Done', doneReady: true })
            await done(session)
            expect(allSentBy(turn)).toEqual([
                expect.objectContaining({ type: ActionType.GuildAction, guildId, fn: 'pull' })
            ])
        }
    )

    it('two quick presses on the last good send it once', async () => {
        const turn = await table(goodsPull('merchant', 'feast'))
        const { session } = turn
        pickCard(session)
        const { most } = pairOf(session)
        for (let press = 1; press < most; press += 1) {
            await pressPiece(session, lit(session)[0].id)
        }
        const last = lit(session)[0].press
        assertExists(last, 'One good is left to press')
        await Promise.all([pressGrown(session, last), pressGrown(session, last)])
        await settled(session)
        expect(allSentBy(turn)).toHaveLength(1)
    })
})

describe('R-3.16.3 the space a feast is made at', () => {
    /** A pawn of each stands on two spaces, so the master's push is a feast at either. */
    const twoSpaces: GuildArrange = (state, { seat, other }) => {
        setJourneyman(state, seat, 'farmer', other)
        moveOne(state, seat, SecondSpace)
        moveOne(state, other, SecondSpace)
        // Rows and columns score alike, so no count is asked.
        setBarn(state, { iron: 3, wood: 1 })
        setMarket(state, FullMarket)
        barrelSulfur(state, seat)
    }

    it('Contract, Guild and Feast: the Farmer grown alone lights no space, and the phone frames no map', async () => {
        const { session } = await table(twoSpaces)
        pickCard(session)
        // The Farmer alone is lit, so it grows for the seat.
        expect(session.guild.entry('guild')).toEqual({ value: 'farmer', source: 'auto' })
        expect(grownOf(session).opens.map(({ fn }) => fn)).toEqual(['pull', 'push'])
        expect(litTargets(session)).toEqual([])
        expect(session.pickFrame).toBeUndefined()
        await pressStrip(session, 'push')
        expect(pairOf(session).fn).toBe('push')
        expect(litTargets(session)).toEqual([])
        expect(session.pickFrame).toBeUndefined()
    })

    /**
     * And the Merchant's journeyman too, its pull open, its master (the third seat) met on the
     * standing space alone.
     */
    const twoGuilds: GuildArrange = (state, { seat, other, third }) => {
        setMaster(state, other, 'farmer')
        setMaster(state, third, 'merchant')
        setPawns(state, seat, ['farmer', 'farmer', 'merchant', 'merchant'])
        state.recomputeRanks(seat)
        moveOne(state, seat, SecondSpace)
        moveOne(state, other, SecondSpace)
        setBarn(state, { iron: 3, wood: 1 })
        setMarket(state, FullMarket)
        barrelSulfur(state, seat)
    }

    async function sent(byMap: boolean): Promise<readonly GameAction[]> {
        const turn = await table(twoGuilds)
        const { session } = turn
        pickCard(session)
        expect(litTargets(session)).toEqual(
            [
                guildTarget('farmer'),
                guildTarget('merchant'),
                spaceTarget(SecondSpace),
                spaceTarget(StandingSpace)
            ].toSorted()
        )
        if (byMap) {
            await pressTarget(session, spaceTarget(StandingSpace))
            expect(allSentBy(turn)).toEqual([])
            expect(litTargets(session)).toEqual(
                [
                    guildTarget('farmer'),
                    guildTarget('merchant'),
                    spaceTarget(SecondSpace)
                ].toSorted()
            )
            await pressTarget(session, guildTarget('farmer'))
        } else {
            await pressTarget(session, guildTarget('farmer'))
            expect(litTargets(session)).toEqual([guildTarget('merchant')])
            expect(grownOf(session).opens.map(({ fn }) => fn)).toEqual(['pull', 'push'])
            await pressStrip(session, 'push')
        }
        expect(pairOf(session).fn).toBe('push')
        for (const good of ['iron', 'iron', 'wood', 'iron']) {
            await pressPiece(session, `good:${good}`)
        }
        const actions = allSentBy(turn)
        host?.close()
        host = undefined
        return actions
    }

    it('R-3.16.3 a strip press uses the first space in board order; a map press, the space pressed', async () => {
        const [byStrip] = await sent(false)
        const [byMap] = await sent(true)
        assertExists(byStrip, 'The strip’s feast was sent')
        assertExists(byMap, 'The map’s feast was sent')
        expect(byStrip).toMatchObject({ type: ActionType.Feast, spaceId: SecondSpace })
        expect(byMap).toMatchObject({ type: ActionType.Feast, spaceId: StandingSpace })
        const without = ({ spaceId: _space, ...rest }: GameAction & { spaceId?: unknown }) => ({
            ...rest,
            id: '',
            createdAt: undefined
        })
        expect(without(byMap)).toEqual(without(byStrip))
    })
})

describe('R-3.16-H2 the reward tab adds the feast’s +3 after the threshold part', () => {
    it('R-3.16-H2 below the threshold: the vp a grey 0, the +3 still gold', async () => {
        const { session } = await table(twoFeasts)
        pickCard(session)
        await pressTarget(session, guildTarget('merchant'))
        await pressStrip(session, 'push')
        await pressPiece(session, 'good:wood')
        const reward = pairOf(session).reward
        expect(reward.pieces.map(({ kind }) => kind)).toEqual(['lines', 'vp', 'feast'])
        expect(rewardOf(session).vp).toEqual({ kind: 'vp', low: 0, high: 0 })
        expect(rewardOf(session).feast).toEqual({ kind: 'feast', vp: 3 })
        expect(reward.reached).toBe(false)
        expect(reward.label).toContain('feast 3 vp')
    })

    it('R-3.16-H2 above the threshold: its vp, then the +3', async () => {
        const { session } = await table(twoFeasts)
        pickCard(session)
        await pressTarget(session, guildTarget('farmer'))
        expect(pairOf(session).fn).toBe('push')
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:iron')
        await pressPiece(session, 'good:wood')
        const reward = pairOf(session).reward
        expect(reward.pieces.map(({ kind }) => kind)).toEqual(['lines', 'vp', 'feast'])
        expect(reward.reached).toBe(true)
        expect(rewardOf(session).feast).toEqual({ kind: 'feast', vp: 3 })
    })
})
