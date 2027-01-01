import {
    giveTile,
    holdWrit,
    setBeads,
    setMarket,
    setMaster,
    setPawns,
    setRowMarkers,
    setScrolls,
    setShillings
} from '@tabletop/feudum/testing'
import { assertExists } from '@tabletop/common'
import type { GuildId, HydratedFeudumGameState, MonsterId } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdFood } from '$lib/testing/followUpTable.js'
import {
    guildTable,
    seatRowIndex,
    type GuildArrange,
    type GuildTable
} from '$lib/testing/guildTable.js'
import { raiseWrit, writOf } from '$lib/testing/matSteps.js'
import { settled } from '$lib/testing/sessionHarness.js'
import {
    allSentBy,
    grownOf,
    litPiece,
    openGuildFunction,
    pressGrown,
    pressTarget,
    tilesGlowing,
    undo
} from '$lib/testing/sessionSteps.js'
import { ruleTown } from '$lib/testing/turnTable.js'
import { plateCellsOf, type PlateCell } from './ownPlate.js'
import type { FeudumGameSession } from './session.svelte.js'

const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'

let turn: GuildTable | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    turn?.host.close()
    turn = undefined
    vi.restoreAllMocks()
})

async function trading(guild: GuildId, arrange: GuildArrange): Promise<GuildTable> {
    turn = await guildTable((state, seats) => {
        setShillings(state, seats.seat, 20)
        arrange(state, seats)
    })
    await openGuildFunction(turn.session, guild, 'trade')
    return turn
}

const market = (state: HydratedFeudumGameState) => {
    setMarket(state, { iron: 4, wood: 4, sulfur: 4 })
}

const numbersOf = (cells: readonly PlateCell[]) =>
    Object.fromEntries(cells.map(({ key, count }) => [key, count]))

function plateNow({ ownPlate }: FeudumGameSession) {
    assertExists(ownPlate, 'Contract, The own plate: the seat has its plate')
    return ownPlate
}

const counts = (session: FeudumGameSession) => numbersOf(plateNow(session).cells)
const held = ({ session, seat }: GuildTable) => numbersOf(plateCellsOf(session.gameState, seat))
const tags = (session: FeudumGameSession) => Object.fromEntries(plateNow(session).staged ?? [])

async function buy(session: FeudumGameSession, ...goods: string[]): Promise<void> {
    for (const good of goods) {
        const piece = grownOf(session).trade?.pieces.find(
            ({ role, pick }) => role === 'lit' && pick.kind === 'good' && pick.good === good
        )
        assertExists(piece?.press, `A lit ${good}`)
        await pressGrown(session, piece.press)
    }
}

async function sulfurTo(session: FeudumGameSession, to: 'barrel' | 'supply'): Promise<void> {
    const pair = grownOf(session).trade?.wine.at(-1)
    assertExists(pair, 'The sulfur asks where it goes')
    await pressGrown(session, () => {
        pair.press(to)
    })
}

async function done({ session }: GuildTable): Promise<void> {
    await session.pressPlayedDone()
    await settled(session)
}

async function tame(session: FeudumGameSession, monster: MonsterId): Promise<void> {
    const chip = grownOf(session).trade?.tames.find((one) => one.monster === monster)
    assertExists(chip, `A chip for the ${monster}`)
    await pressGrown(session, chip.press)
}

/** R-4.6.3 A town for each monster to stand by. */
const fourInRow =
    (towns: number, more: GuildArrange = () => {}): GuildArrange =>
    (state, seats) => {
        const markers = [0, 0, 0, 0]
        markers[seatRowIndex(state, seats.seat)] = 4
        setRowMarkers(state, markers)
        for (let ruled = 0; ruled < towns; ruled++) {
            ruleTown(state, seats.seat)
        }
        more(state, seats)
    }

describe('R-4.6.3 Contract, The own plate: a staged trade counts there as it is bought', () => {
    it('R-4.6.2 each good bought adds itself and takes its price, told under both; Undo takes all back', async () => {
        const table = await trading('merchant', market)
        const { session } = table
        const before = held(table)
        expect(tags(session)).toEqual({})
        const prices: number[] = []
        for (const good of ['iron', 'iron']) {
            const lit = grownOf(session).trade?.pieces.find(
                ({ role, pick }) => role === 'lit' && pick.kind === 'good' && pick.good === good
            )
            assertExists(lit, 'The next iron')
            prices.push(lit.price)
            await buy(session, good)
        }
        const [one, two] = prices
        expect(tags(session)).toEqual({ 'good:iron': 2, shillings: -(one + two) })
        expect(counts(session)).toEqual({
            ...before,
            'good:iron': before['good:iron'] + 2,
            shillings: before.shillings - one - two
        })
        await undo(session)
        expect(tags(session)).toEqual({})
        expect(counts(session)).toEqual(before)
        expect(allSentBy(table)).toEqual([])
    })

    it('R-4.10.2 a sulfur counts once it is bound for the supply, and never for the barrel', async () => {
        const table = await trading('merchant', market)
        const { session } = table
        await buy(session, 'sulfur')
        expect(Object.keys(tags(session))).toEqual(['shillings'])
        await sulfurTo(session, 'supply')
        expect(tags(session)).toMatchObject({ 'good:sulfur': 1 })
        await sulfurTo(session, 'barrel')
        expect(Object.keys(tags(session))).toEqual(['shillings'])
    })

    for (const to of ['barrel', 'supply'] as const) {
        it(`R-4.10.2 iron and a sulfur to the ${to}: the plate already reads what the State holds after the send`, async () => {
            const table = await trading('merchant', market)
            await buy(table.session, 'iron', 'sulfur')
            await sulfurTo(table.session, to)
            const staged = counts(table.session)
            expect(staged).not.toEqual(held(table))
            await done(table)
            expect(allSentBy(table)).toHaveLength(1)
            expect(held(table)).toEqual(staged)
            expect(counts(table.session)).toEqual(staged)
            expect(tags(table.session)).toEqual({})
        })
    }

    it('R-4.6.2 a member’s own share comes back, and the plate counts it', async () => {
        const table = await trading('merchant', (state, seats) => {
            market(state)
            setMaster(state, seats.seat, 'merchant')
        })
        await buy(table.session, 'iron', 'wood')
        const staged = counts(table.session)
        const price = (grownOf(table.session).trade?.pieces ?? [])
            .filter(({ role }) => role === 'staged')
            .reduce((total, piece) => total + piece.price, 0)
        expect(-(tags(table.session).shillings ?? 0)).toBeLessThan(price)
        await done(table)
        expect(held(table)).toEqual(staged)
    })

    it('R-4.6-H1 a Noble’s first seal takes its price; what is counted is what is paid', async () => {
        const table = await trading('noble', (state) => {
            setScrolls(state, [R1C1, R1C2])
        })
        await pressGrown(table.session, litPiece(table.session, `scroll:${R1C1}`).press)
        expect(Object.keys(tags(table.session))).toEqual(['shillings'])
        const staged = counts(table.session)
        await done(table)
        expect(held(table)).toEqual(staged)
    })

    it('R-4.6-H2 a Monk’s draw staged for Done takes its price', async () => {
        const table = await trading('monk', (state) => {
            setBeads(state, { rosary: [5, 2], chickens: [] })
        })
        await pressGrown(table.session, litPiece(table.session, 'beads').press)
        expect(allSentBy(table)).toEqual([])
        expect(Object.keys(tags(table.session))).toEqual(['shillings'])
        const staged = counts(table.session)
        await done(table)
        expect(held(table)).toEqual(staged)
    })

    it('R-4.6.3 a Knight’s row counts whole; a monster pressed takes three back, before its space is and after', async () => {
        const table = await trading('knight', fourInRow(2))
        const { session } = table
        const before = held(table)
        const { price, press } = litPiece(session, 'row:seat')
        await pressGrown(session, press)
        expect(tags(session)).toEqual({ markers: 4, shillings: -price })
        await tame(session, 'behemoth')
        expect(session.guildPanel?.stage).toBe('map')
        expect(tags(session)).toEqual({ markers: 1, shillings: -price })
        const staged = counts(session)
        expect(staged.markers).toBe(before.markers + 1)
        const [space] = table.session.guild.pick?.targets ?? []
        assertExists(space, 'A space to deploy to')
        await pressTarget(session, space.target)
        await settled(session)
        expect(allSentBy(table)).toHaveLength(1)
        expect(held(table)).toEqual(staged)
    })

    // A farmer's master first, whose marker is the last of its supply.
    for (const { seat: who, pawns, kept, tames } of [
        {
            seat: 'whose ranks all have their markers',
            pawns: ['farmer', 'farmer', 'farmer'],
            kept: 4
        },
        { seat: 'one marker short of a rank', pawns: ['farmer', 'farmer', 'monk'], kept: 3 },
        { seat: 'two markers short', pawns: ['farmer', 'noble', 'monk'], kept: 2 },
        {
            seat: 'one marker short that tames a monster',
            pawns: ['farmer', 'farmer', 'monk'],
            kept: 0,
            tames: true
        }
    ] satisfies readonly { seat: string; pawns: GuildId[]; kept: number; tames?: true }[]) {
        it(`R-4.5.2, R-4.6.3 a Knight’s row for a seat ${who}: ${kept} markers counted, as the State holds after the send`, async () => {
            const table = await trading(
                'knight',
                fourInRow(1, (state, { seat }) => {
                    setMaster(state, seat, 'farmer')
                    state.getPlayerState(seat).influenceSupply = 0
                    setPawns(state, seat, pawns)
                })
            )
            const { session } = table
            expect(held(table).markers).toBe(0)
            await pressGrown(session, litPiece(session, 'row:seat').press)
            if (tames) {
                await tame(session, 'behemoth')
            }
            expect(tags(session).markers ?? 0).toBe(kept)
            const staged = counts(session)
            if (tames) {
                const [space] = session.guild.pick?.targets ?? []
                assertExists(space, 'A space to deploy to')
                await pressTarget(session, space.target)
                await settled(session)
            } else {
                await done(table)
            }
            expect(allSentBy(table)).toHaveLength(1)
            expect(held(table)).toEqual(staged)
            expect(held(table).markers).toBe(kept)
        })
    }

    it('R-4.6.3 Done on the map with a monster pressed and no space sends the row alone, its markers whole', async () => {
        const table = await trading('knight', fourInRow(1))
        const { session } = table
        const before = held(table)
        await pressGrown(session, litPiece(session, 'row:seat').press)
        await tame(session, 'behemoth')
        expect(tags(session).markers).toBe(1)
        await done(table)
        const [sent] = allSentBy(table)
        expect(sent).not.toHaveProperty('params.monster')
        expect(held(table).markers).toBe(before.markers + 4)
        expect(counts(session)).toEqual(held(table))
    })

    it('R-4.4-H1 a tile and the mandate it could pay for: no writ rises and no tile pays or starts while a trade is staged; Undo gives both back', async () => {
        const mandate = 'writ.mandate.5'
        const table = await trading('merchant', (state, { seat }) => {
            market(state)
            // Its half wants a wood and a food: the tile's wood would meet the one being bought.
            holdFood(state, seat, 1)
            giveTile(state, seat)
            holdWrit(state, seat, mandate)
        })
        const { session, seat } = table
        const [tileId] = session.gameState.getPlayerState(seat).regionTiles
        const tilePresses = () =>
            plateNow(session).cells.filter(
                ({ kind, pays, choice }) => kind === 'tile' && (pays ?? choice?.press)
            )
        await buy(session, 'wood')
        expect(tags(session)).toMatchObject({ 'good:wood': 1 })
        expect(counts(session)['good:wood']).toBe(held(table)['good:wood'] + 1)
        expect(writOf(session, mandate).press).toBeUndefined()
        expect(tilePresses()).toEqual([])

        while (session.guild.hasManual) {
            await undo(session)
        }
        expect(tags(session)).toEqual({})
        expect(counts(session)).toEqual(held(table))
        await raiseWrit(session, mandate)
        expect(tilesGlowing(session)).toEqual([tileId])
        expect(tags(session)).toEqual({})
    })

    it('docs/hidden-information.md: another seat’s session reads the State’s counts until the send', async () => {
        const table = await trading('merchant', market)
        const watcher = await table.host.openSeat(table.other)
        const before = counts(watcher)
        await buy(table.session, 'iron')
        expect(counts(watcher)).toEqual(before)
        expect(tags(watcher)).toEqual({})
    })
})
