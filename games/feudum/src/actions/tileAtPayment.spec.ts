import { describe, expect, it } from 'vitest'
import type { SpaceId } from '../data/board.js'
import { ActionCards, type ActionCardKind } from '../data/cards.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { placeMarker } from '../model/locationControl.js'
import { locationKindOf } from '../model/locationDiscs.js'
import { conservationBreaks } from '../model/conservation.js'
import type { WildTileSpend } from '../model/payments.js'
import { giveTile } from '../testing/atWill.js'
import {
    setCarts,
    setMarket,
    setMaster,
    setPawns,
    StandingSpace,
    tableAtGuild
} from '../testing/guilds.js'
import { giveGood, setUp, spaceOfKind, tableImproving } from '../testing/improving.js'
import { canonicalOf } from '../testing/state.js'
import { tableAtPlayingCards, type Table } from '../testing/table.js'
import { cardPlayOffers, dejaVuCover } from './cardPlay.js'
import { feastCover, feastOffers } from './feast.js'
import { improveCovers } from './improve.js'
import { tendLandscapeCover } from './tendLandscape.js'

/** R-4.4-H1 The seat's own goods of this kind go back to the haversack: a tile must bring one. */
function emptyOf(state: HydratedFeudumGameState, playerId: string, good: 'wood' | 'saltpeter') {
    const { goods } = state.getPlayerState(playerId)
    state.supply.haversack[good] += goods[good]
    goods[good] = 0
}

/** R-4.3.3 Out of the haversack, into another seat's goods, so it can't serve a tile. */
function drainHaversack(table: Table, playerId: string, good: 'wood' | 'saltpeter' | 'sulfur') {
    table.moveTo((state) => {
        const other = state.turnManager.turnOrder.find((seat) => seat !== playerId) ?? playerId
        state.getPlayerState(other).goods[good] += state.supply.haversack[good]
        state.supply.haversack[good] = 0
        return MachineState.PlayingCards
    })
}

/** R-4.11-H2 Out of the game, its landscape still shown, in no seat's hand. */
function expectSpent(table: Table, playerId: string, tileId: string) {
    const state = table.hydrated()
    expect(state.tilesOutOfGame).toContain(tileId)
    expect(state.tileLandscapes[tileId]).toBeDefined()
    expect(state.getPlayerState(playerId).regionTiles).not.toContain(tileId)
    expect(conservationBreaks(canonicalOf(state))).toEqual([])
}

function improving() {
    const { table, playerId, spaceId } = tableImproving('outpost')
    setUp(table, (state) => {
        emptyOf(state, playerId, 'wood')
        giveTile(state, playerId)
    })
    const [tileId] = table.seat(playerId).regionTiles
    const improve = { type: ActionType.Improve, spaceId, discId: 'disc.double.1' }
    return { table, playerId, spaceId, tileId, improve }
}

function tending() {
    const table = tableAtPlayingCards(() => ({ cards: ['improve', 'move', 'tax', 'guild'] }))
    const playerId = table.asked
    const spaceId = spaceOfKind(table.hydrated(), 'farm')
    setUp(table, (state) => {
        placeMarker(state, table.order[1], spaceId)
        placeMarker(state, playerId, spaceId)
        state.recomputeRanks()
        emptyOf(state, playerId, 'wood')
        giveTile(state, playerId)
        giveTile(state, playerId)
    })
    const [tended, spent] = table.seat(playerId).regionTiles
    const tend = { type: ActionType.TendLandscape, tileId: tended, spaceId, collect: false }
    return { table, playerId, spaceId, tended, spent, tend }
}

function feasting() {
    const { table, playerId, others } = tableAtGuild((state, seat, rest) => {
        setPawns(state, seat, ['knight'])
        setMaster(state, rest[0], 'merchant')
        setMarket(state, { iron: 2, wood: 3 })
        setCarts(state, { iron: 1 })
        giveTile(state, seat)
    })
    const [tileId] = table.seat(playerId).regionTiles
    const feast = {
        type: ActionType.Feast,
        spaceId: StandingSpace,
        opponentId: others[0],
        guildId: 'merchant',
        params: { goods: ['iron', 'wood', 'iron', 'wood'] }
    }
    return { table, playerId, tileId, feast }
}

function replaying() {
    const table = tableAtPlayingCards(() => ({ cards: ['repeat', 'tax', 'guild', 'move'] }))
    const playerId = table.asked
    table.moveTo((state) => {
        emptyOf(state, playerId, 'saltpeter')
        state.getPlayerState(playerId).played.push({ kind: 'explore', use: 'forfeited' })
        placeMarker(state, playerId, spaceOfKind(state, 'outpost'))
        giveTile(state, playerId)
        return MachineState.PlayingCards
    })
    const [tileId] = table.seat(playerId).regionTiles
    const replay = { type: ActionType.Explore, revealsInfo: true, asRepeat: 'deja-vu' }
    return { table, playerId, tileId, replay }
}

describe('R-4.3-H3 a tile carried on the payment covers it in the same press', () => {
    it('Improve: the wood comes from the tile, and the farm is built', () => {
        const { table, playerId, spaceId, tileId, improve } = improving()
        const processed = table.send(playerId, {
            ...improve,
            wildTiles: [{ tileId, good: 'wood' }]
        })
        expect(processed[0]).toMatchObject({ type: ActionType.Improve })
        expect(locationKindOf(table.hydrated().spaces[spaceId].location)).toBe('farm')
        expect(table.seat(playerId).goods.wood).toBe(0)
        expectSpent(table, playerId, tileId)
    })

    it('R-3.9.3 Tend Landscape: one tile brings the wood, the other is tended', () => {
        const { table, playerId, spaceId, tended, spent, tend } = tending()
        table.send(playerId, { ...tend, wildTiles: [{ tileId: spent, good: 'wood' }] })
        expect(table.hydrated().spaces[spaceId].landscape?.tileId).toBe(tended)
        expect(table.seat(playerId).goods.wood).toBe(0)
        expectSpent(table, playerId, spent)
    })

    it('R-3.16, R-4.10.2 Feast: the tile brings the barrel sulfur, and the feast takes it', () => {
        const { table, playerId, tileId, feast } = feasting()
        expect(table.seat(playerId).barrel).toBe(0)
        table.send(playerId, {
            ...feast,
            wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
        })
        expect(table.seat(playerId).barrel).toBe(0)
        expect(table.seat(playerId).played.at(-1)).toMatchObject({ kind: 'guild', use: 'special' })
        expectSpent(table, playerId, tileId)
    })

    it('R-3.15.2 Déjà Vu: the tile brings the saltpeter, and the card replays', () => {
        const { table, playerId, tileId, replay } = replaying()
        table.send(playerId, { ...replay, wildTiles: [{ tileId, good: 'saltpeter' }] })
        expect(table.seat(playerId).goods.saltpeter).toBe(0)
        expect(table.seat(playerId).played.at(-1)).toMatchObject({
            kind: 'repeat',
            replayedKind: 'explore',
            dejaVu: true
        })
        expectSpent(table, playerId, tileId)
    })
})

describe('R-3.15.2, R-4.3-H3 Déjà Vu replays each card without x2 for the saltpeter a tile brings', () => {
    /** Every card's own price stands in the seat's goods: the saltpeter alone is short. */
    function shortOfSaltpeter(played: ActionCardKind) {
        const table = tableAtPlayingCards(() => ({ cards: ['repeat', 'guild', 'move'] }))
        const playerId = table.asked
        const farm = spaceOfKind(table.hydrated(), 'farm')
        const at: Record<'farm' | 'tended' | 'town' | 'outpost', SpaceId> = {
            farm,
            tended: spaceOfKind(table.hydrated(), 'farm', [farm]),
            town: spaceOfKind(table.hydrated(), 'town'),
            outpost: spaceOfKind(table.hydrated(), 'outpost')
        }
        setUp(table, (state) => {
            placeMarker(state, table.order[1], at.tended)
            for (const spaceId of Object.values(at)) {
                placeMarker(state, playerId, spaceId)
            }
            state.recomputeRanks()
            emptyOf(state, playerId, 'saltpeter')
            giveGood(state, playerId, 'wood')
            giveGood(state, playerId, 'food')
            state.getPlayerState(playerId).played.push({ kind: played, use: 'regular' })
            giveTile(state, playerId)
            giveTile(state, playerId)
        })
        const [tended, spent] = table.seat(playerId).regionTiles
        const [on, off] = table
            .seat(playerId)
            .pawns.toSorted((one, other) => Number(!one.spaceId) - Number(!other.spaceId))
        return { table, playerId, at, tended, spent, on, off }
    }
    type Replayed = ReturnType<typeof shortOfSaltpeter>

    it('those cards are Explore, Harvest, Improve, Migrate and Tax', () => {
        const replayed = ActionCards.filter(
            ({ kind, symbols }) => kind !== 'repeat' && symbols.replay === null
        )
        expect(replayed.map(({ kind }) => kind).toSorted()).toEqual([
            'explore',
            'harvest',
            'improve',
            'migrate',
            'tax'
        ])
    })

    it.each<[string, ActionCardKind, (table: Replayed) => { type: ActionType }]>([
        ['Explore', 'explore', () => ({ type: ActionType.Explore, revealsInfo: true })],
        [
            'Harvest',
            'harvest',
            ({ at }) => ({
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId: at.farm,
                mode: 'plain'
            })
        ],
        [
            'Improve',
            'improve',
            ({ at }) => ({
                type: ActionType.Improve,
                spaceId: at.outpost,
                discId: 'disc.double.1'
            })
        ],
        [
            'Tend Landscape',
            'improve',
            ({ at, tended }) => ({
                type: ActionType.TendLandscape,
                tileId: tended,
                spaceId: at.tended,
                collect: false
            })
        ],
        [
            'Migrate, a pawn onto the board',
            'migrate',
            ({ off, at }) => ({
                type: ActionType.Migrate,
                pawn: off.n,
                onto: { character: 'monk', spaceId: at.farm }
            })
        ],
        [
            'Migrate, a pawn off the board',
            'migrate',
            ({ on }) => ({ type: ActionType.Migrate, pawn: on.n, onto: 'off' })
        ],
        ['Tax', 'tax', () => ({ type: ActionType.Tax })]
    ])('%s', (_name, kind, playOf) => {
        const replayed = shortOfSaltpeter(kind)
        const { table, playerId, spent } = replayed
        expect(dejaVuCover(table.hydrated(), playerId)?.kinds).toEqual([kind])
        const play = { ...playOf(replayed), asRepeat: 'deja-vu' }
        expect(table.refusal(playerId, play)).toBe('Déjà Vu needs a saltpeter.')

        table.send(playerId, { ...play, wildTiles: [{ tileId: spent, good: 'saltpeter' }] })

        expect(table.seat(playerId).goods.saltpeter).toBe(0)
        expect(table.seat(playerId).played.at(-1)).toMatchObject({
            kind: 'repeat',
            replayedKind: kind,
            dejaVu: true
        })
        expectSpent(table, playerId, spent)
    })
})

describe('R-4.3-H3, R-4.3-H2 a tile the payment carries is refused', () => {
    it('when the haversack holds none of its good', () => {
        const { table, playerId, tileId, improve } = improving()
        drainHaversack(table, playerId, 'wood')
        expect(table.refusal(playerId, { ...improve, wildTiles: [{ tileId, good: 'wood' }] })).toBe(
            "You can't spend those region tiles."
        )
        const feast = feasting()
        drainHaversack(feast.table, feast.playerId, 'sulfur')
        expect(
            feast.table.refusal(feast.playerId, {
                ...feast.feast,
                wildTiles: [{ tileId: feast.tileId, good: 'sulfur', sulfurToBarrel: true }]
            })
        ).toBe("You can't spend those region tiles.")
    })

    it('when the seat does not hold it, or tends the tile it spends', () => {
        const { table, playerId, tended, tend } = tending()
        expect(
            table.refusal(playerId, { ...tend, wildTiles: [{ tileId: tended, good: 'wood' }] })
        ).toBe("You haven't collected that tile.")
        const improve = improving()
        expect(
            improve.table.refusal(improve.playerId, {
                ...improve.improve,
                wildTiles: [{ tileId: 'tile.forest.iv', good: 'wood' }]
            })
        ).toBe("You can't spend those region tiles.")
    })

    it('on a card play that pays no good', () => {
        const { table, playerId, tileId } = replaying()
        expect(
            table.refusal(playerId, {
                type: ActionType.Tax,
                wildTiles: [{ tileId, good: 'wood' }]
            })
        ).toBe('Only a payment takes a tile.')
    })
})

describe('R-4.3-H3 without a tile, the payment is as before', () => {
    it('an Action with no tiles is refused for the good it falls short of', () => {
        const { table, playerId, improve } = improving()
        expect(table.refusal(playerId, improve)).toBe(
            'Improving an outpost to a farm needs a wood.'
        )
        const tend = tending()
        expect(tend.table.refusal(tend.playerId, tend.tend)).toBe('Tend Landscape needs a wood.')
        const feast = feasting()
        expect(feast.table.refusal(feast.playerId, feast.feast)).toBe(
            'Feast needs a sulfur in your barrel.'
        )
        const replay = replaying()
        expect(replay.table.refusal(replay.playerId, replay.replay)).toBe(
            'Déjà Vu needs a saltpeter.'
        )
    })

    it('the old route still pays: a tile spent at will, then the payment', () => {
        const { table, playerId, spaceId, tileId, improve } = improving()
        table.send(playerId, { type: ActionType.SpendRegionTile, tileId, good: 'wood' })
        table.send(playerId, improve)
        expect(locationKindOf(table.hydrated().spaces[spaceId].location)).toBe('farm')
        expectSpent(table, playerId, tileId)
    })
})

describe('R-4.3-H3 the offers name the payment short and the tiles that cover it', () => {
    it('Improve: the space, its good, and every held tile', () => {
        const { table, playerId, spaceId, tileId } = improving()
        expect(improveCovers(table.hydrated(), playerId)).toEqual([
            expect.objectContaining({
                spaceId,
                from: 'outpost',
                to: 'farm',
                cover: { good: 'wood', tileIds: [tileId] }
            })
        ])
        drainHaversack(table, playerId, 'wood')
        expect(improveCovers(table.hydrated(), playerId)).toEqual([])
    })

    it('Tend Landscape: the wood, the tiles, and the spaces open to it', () => {
        const { table, playerId, spaceId, tended, spent } = tending()
        expect(tendLandscapeCover(table.hydrated(), playerId)).toEqual({
            cover: { good: 'wood', tileIds: [tended, spent] },
            tiles: [
                expect.objectContaining({ tileId: tended }),
                expect.objectContaining({ tileId: spent })
            ],
            spaceIds: [spaceId]
        })
        expect(cardPlayOffers(table.hydrated(), playerId).cards).toContainEqual({
            kind: 'improve',
            special: false,
            wildTileNeeded: true,
            forfeitOnly: false
        })
    })

    it('Tend Landscape: one tile alone can not be both spent and tended', () => {
        const { table, playerId, spent } = tending()
        table.send(playerId, { type: ActionType.SpendRegionTile, tileId: spent, good: 'iron' })
        expect(tendLandscapeCover(table.hydrated(), playerId)).toBeUndefined()
    })

    it('Feast: the card is playable with the tile, and its feasts open with it', () => {
        const { table, playerId, tileId } = feasting()
        const state = table.hydrated()
        expect(feastCover(state, playerId)).toEqual({
            good: 'sulfur',
            sulfurToBarrel: true,
            tileIds: [tileId]
        })
        expect(cardPlayOffers(state, playerId).cards).toContainEqual({
            kind: 'guild',
            special: false,
            wildTileNeeded: true,
            forfeitOnly: false
        })
        expect(feastOffers(state, playerId)).toEqual([])
        const wildTiles: WildTileSpend[] = [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
        expect(feastOffers(state, playerId, { wildTiles }).length).toBeGreaterThan(0)
    })

    it('Déjà Vu: the saltpeter, the tiles and the cards it could replay', () => {
        const { table, playerId, tileId } = replaying()
        expect(dejaVuCover(table.hydrated(), playerId)).toEqual({
            kinds: ['explore'],
            cover: { good: 'saltpeter', tileIds: [tileId] }
        })
        drainHaversack(table, playerId, 'saltpeter')
        expect(dejaVuCover(table.hydrated(), playerId)).toBeUndefined()
    })

    it('no cover while the seat holds the good', () => {
        const { table, playerId } = tableImproving('outpost')
        setUp(table, (state) => {
            giveGood(state, playerId, 'wood')
            giveTile(state, playerId)
        })
        expect(improveCovers(table.hydrated(), playerId)).toEqual([])
    })
})
