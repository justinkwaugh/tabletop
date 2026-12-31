import { describe, expect, it } from 'vitest'
import {
    Visibility,
    assert,
    getPrng,
    isSameSimultaneousGroup,
    latestPlayerUndoTarget,
    replaceSupersededAction,
    unprocessed,
    type GameAction,
    type GameConfig
} from '@tabletop/common'
import { isRevealCities } from '../actions/rounds.js'
import { isBuild } from '../actions/cityBuilding.js'
import { isOrderHarvest } from '../actions/orderHarvest.js'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { ProducerKind } from '../model/countryside.js'
import { loose } from '../model/harvest.js'
import type { HexId } from '../model/hexes.js'
import {
    AntiquityGameStateValidator,
    HydratedAntiquityGameState,
    type AntiquityProjectedState
} from '../model/gameState.js'
import { explorableHexes } from '../model/exploring.js'
import { pollutableHexes } from '../model/pollution.js'
import { producerSites } from '../model/producers.js'
import { goods, put } from '../testing/position.js'
import { mannedHouses, settled } from '../testing/setup.js'
import { engine, type Table } from '../testing/table.js'
import { AntiquityActionSchemas } from './actionSchemas.js'
import { ActionType } from './actions.js'
import { AntiquityProgression } from './progression.js'
import { AntiquityRuntime } from './runtime.js'
import { MachineState } from './states.js'

type Perspective = Visibility.Perspective

const ann = { kind: 'player', playerId: 'ann' } as const
const ben = { kind: 'player', playerId: 'ben' } as const
const spectator = { kind: 'spectator' } as const

function projected(state: AntiquityProjectedState, perspective: Perspective) {
    assert(AntiquityGameStateValidator.Check(state), 'Expected the complete state')
    return AntiquityRuntime.visibility.state.project(state, perspective)
}

const cart = (table: Table, playerId: string, x: number) => ({
    type: ActionType.Build,
    order: {
        building: BuildingType.CartShop,
        placement: { cityId: table.player(playerId).estate.cityIds[0], x, y: 1, turn: 0 },
        payment: [Good.Wood]
    }
})

function building(count = 2, config: GameConfig = {}): Table {
    const table = settled(count, config)
    table.edit((state) => state.players.forEach((player) => mannedHouses(player, 4)))
    return table
}

function historyOf(table: Table, perspective: Perspective): readonly GameAction[] {
    return Visibility.projectActionHistory({
        currentState: table.state,
        actions: table.processed,
        visibility: AntiquityRuntime.visibility,
        perspective,
        replay: { game: table.game, runtime: AntiquityRuntime }
    }).actions
}

describe('secret city building', () => {
    it('registers every action type for projection', () => {
        expect(Object.keys(AntiquityActionSchemas).toSorted()).toEqual(
            Object.values(ActionType).toSorted()
        )
    })

    it('shows a player’s building to nobody else until everyone has finished', () => {
        const table = building()
        table.act('ann', cart(table, 'ann', 0))
        const own = projected(table.state, ann).players[0]
        expect(own.plan?.estate.buildings).toHaveLength(5)
        for (const perspective of [ben, spectator]) {
            const state = projected(table.state, perspective)
            expect(state.players[0]).not.toHaveProperty('plan')
            expect(state.players[0].estate.goods[Good.Wood]).toBe(6)
            const last = historyOf(table, perspective).at(-1)
            expect(last).not.toHaveProperty('order')
            expect(last?.type).not.toBe(ActionType.Build)
        }
        expect(isBuild(historyOf(table, ann).at(-1))).toBe(true)
        table.act('ann', { type: ActionType.FinishCities })
        const processed = table.act('ben', { type: ActionType.FinishCities })
        const reveal = processed.find(isRevealCities)
        expect(reveal?.metadata?.players[0].report.built).toMatchObject([
            { type: BuildingType.CartShop, payment: [Good.Wood] }
        ])
        expect(projected(table.state, ben).players[0].estate.buildings).toHaveLength(5)
        expect(latestPlayerUndoTarget(table.processed, 'ben')).toBeUndefined()
    })

    it('opens for the builder, a rival and a spectator, each with their own view', () => {
        const table = building()
        table.act('ann', cart(table, 'ann', 0))
        table.act('ben', cart(table, 'ben', 0))
        const plansSeen = (perspective: Perspective) => {
            const view = projected(table.state, perspective)
            const { players } = AntiquityRuntime.hydrator.hydrateState(view)
            return players.filter(({ plan }) => plan !== undefined).map(({ playerId }) => playerId)
        }
        expect(plansSeen(ann)).toEqual(['ann'])
        expect(plansSeen(ben)).toEqual(['ben'])
        expect(plansSeen(spectator)).toEqual([])
    })

    it('tells the lobby nothing of it, whose progress everyone sees', () => {
        const table = building()
        table.edit((state) => {
            const { estate } = state.getPlayerState('ann')
            put(estate, BuildingType.Cathedral, 2, 1, { saint: Saint.Barbara })
        })
        const progression = new AntiquityProgression()
        const before = progression.progress(table.state)
        table.act('ann', cart(table, 'ann', 0))
        expect(table.player('ann').cities.soundTypes()).toHaveLength(3)
        expect(table.player('ann').estate.soundTypes()).toHaveLength(2)
        expect(progression.progress(table.state)).toEqual(before)
        expect(table.player('ann').plan).toBeDefined()
    })

    it('lets players build from what they themselves can see', () => {
        const table = building()
        table.act('ben', cart(table, 'ben', 0))
        const action = {
            id: 'mine',
            gameId: table.game.id,
            source: table.processed[0].source,
            playerId: 'ann',
            simultaneousGroupId: 'cities-1',
            ...cart(table, 'ann', 2)
        }
        const canonical = engine.executeCanonicalAction({
            game: table.game,
            state: table.state,
            action
        })
        const optimistic = engine.executeAction({
            game: table.game,
            state: projected(table.state, ann),
            action,
            perspective: ann
        })
        expect(optimistic.updatedState).toEqual(projected(canonical.updatedState, ann))
        expect(
            engine.getValidActionTypesForPlayer(table.game, projected(table.state, ann), 'ann', {
                perspective: ann
            })
        ).toContain(ActionType.ManBuilding)
    })

    it('hides the exploration counters and deals them afresh for exploring a line of play', () => {
        const table = settled(3)
        for (const perspective of [ann, spectator]) {
            const view = projected(table.state, perspective)
            expect(view).not.toHaveProperty('buried')
            expect(AntiquityGameStateValidator.Check(view)).toBe(false)
        }
        const sample = AntiquityRuntime.exploration.createFromProjectedState({
            game: table.game,
            state: projected(table.state, ann),
            actions: [],
            perspective: ann,
            random: getPrng(5)
        })
        expect(AntiquityGameStateValidator.Check(sample)).toBe(true)
        expect(sample.buried.map(({ hex }) => hex).toSorted()).toEqual(
            table.state.countryside.counters.toSorted()
        )
    })
})

function trading(): Table {
    const table = building(3)
    table.edit((state) => {
        const player = state.getPlayerState('ann')
        put(player.estate, BuildingType.Market, 0, 1, { manned: true })
        player.estate.goods = goods({ wood: 2, wine: 1 })
    })
    return table
}

const offer = (toId: string, give: object, take: object) => ({
    type: ActionType.OfferTrade,
    toId,
    give: goods(give),
    take: goods(take)
})

describe('trades between players', () => {
    it('sets the goods aside, asks a finished player back and settles for good', () => {
        const table = trading()
        table.act('ben', { type: ActionType.FinishCities })
        table.act('ann', offer('ben', { wine: 1 }, { wood: 2 }))
        expect(table.state.activePlayerIds).toContain('ben')
        expect(table.player('ann').cities.goods[Good.Wine]).toBe(0)
        table.act('ben', { type: ActionType.AcceptOffer, offerId: 'ann#1' })
        expect(table.player('ann').cities.goods).toMatchObject({ wood: 4, wine: 0 })
        expect(table.player('ben').cities.goods).toMatchObject({ wood: 4, wine: 1 })
        expect(table.player('ben').estate.goods[Good.Wine]).toBe(0)
        expect(latestPlayerUndoTarget(table.processed, 'ann')).toBeUndefined()
        expect(latestPlayerUndoTarget(table.processed, 'ben')).toBeUndefined()
    })

    it('gives the goods back when the offer is refused or left unanswered', () => {
        const table = trading()
        table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ann', offer('cleo', { wood: 1 }, { wood: 1 }))
        table.act('ann', { type: ActionType.FinishCities })
        table.act('ben', { type: ActionType.DeclineOffer, offerId: 'ann#1' })
        expect(table.player('ann').cities.goods).toMatchObject({ wood: 1, wine: 1 })
        expect(table.state.activePlayerIds).toContain('ann')
        table.act('cleo', { type: ActionType.FinishCities })
        expect(table.state.offers).toEqual([])
        expect(table.player('ann').cities.goods).toMatchObject({ wood: 2, wine: 1 })
    })

    const accept = (offerId: string) => ({ type: ActionType.AcceptOffer, offerId })
    const market = (table: Table, playerId: string, manned: boolean) =>
        table.edit((state) => {
            put(state.getPlayerState(playerId).estate, BuildingType.Market, 0, 1, { manned })
        })

    it('without a man at a market, goes only to those whose market everyone can see', () => {
        const table = trading()
        market(table, 'cleo', false)
        expect(() => table.act('cleo', offer('ben', { wood: 1 }, {}))).toThrow(/Market/)
        table.act('cleo', offer('ann', { wood: 1 }, {}))
        table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ben', offer('cleo', { wood: 1 }, {}))
        expect(table.state.offers).toHaveLength(3)
    })

    it('sends a man to the market of the player who accepts, if they have one free', () => {
        const table = building(3)
        market(table, 'ann', false)
        const free = () => table.hydrated.men(table.player('ann')).free
        const before = free()
        table.act('ben', offer('ann', { wood: 1 }, {}))
        table.act('ann', accept('ben#1'))
        expect(table.player('ann').cities.works(BuildingType.Market)).toBe(true)
        expect(free()).toBe(before - 1)
        table.act('cleo', offer('ann', { wood: 1 }, {}))
        table.act('ann', accept('cleo#1'))
        expect(free()).toBe(before - 1)
    })

    it('keeps the man at the market whose trade it was, and while an offer waits', () => {
        const table = trading()
        const recall = { type: ActionType.RecallMan, buildingId: 'market-1' }
        table.act('ann', offer('ben', { wine: 1 }, {}))
        expect(() => table.act('ann', recall)).toThrow(/offer/)
        table.act('ann', { type: ActionType.WithdrawOffer, offerId: 'ann#1' })
        table.act('ann', recall)
        table.act('ann', { type: ActionType.ManBuilding, buildingId: 'market-1' })
        table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ben', accept('ann#2'))
        expect(() => table.act('ann', recall)).toThrow(/his work/)
    })

    it('go on in a game stored while the table counted its offers together', () => {
        const table = trading()
        table.act('ann', offer('ben', { wine: 1 }, {}))
        const { players, offers, ...rest } = structuredClone(table.state)
        const stored: unknown = {
            ...rest,
            offersMade: 1,
            offers: offers.map((open) => ({ ...open, id: 'offer-1' })),
            players: players.map(({ offersMade: _offersMade, ...player }) => player)
        }
        assert(AntiquityGameStateValidator.Check(stored), 'A stored game loads')
        table.state = new HydratedAntiquityGameState(stored).dehydrate()
        table.act('ann', offer('cleo', { wood: 1 }, {}))
        table.act('ben', accept('offer-1'))
        table.act('cleo', accept('ann#1'))
        expect(table.state.offers).toEqual([])
        expect(AntiquityGameStateValidator.Check(table.state)).toBe(true)
    })

    it('cannot be accepted without a man for the market', () => {
        const table = building(2)
        market(table, 'ann', false)
        table.act('ben', offer('ann', { wood: 1 }, {}))
        table.edit((state) => {
            for (const house of state.getPlayerState('ann').estate.ofType(BuildingType.House)) {
                house.manned = true
            }
        })
        expect(() => table.act('ann', accept('ben#1'))).toThrow(/Market/)
    })
})

// What the host does: the others' moves of the same group are played again without the player's own.
function withoutMovesOf(table: Table, target: GameAction): AntiquityProjectedState {
    const undone = table.processed.slice(table.processed.findIndex(({ id }) => id === target.id))
    let state = table.state
    for (const action of undone.toReversed()) state = engine.undoProcessedAction({ action, state })
    for (const action of undone) {
        if (action.playerId === target.playerId || !isSameSimultaneousGroup(action, target))
            continue
        const again = { ...structuredClone(action), index: undefined, undoPatch: undefined }
        state = engine.executeCanonicalAction({
            game: table.game,
            state,
            action: again
        }).updatedState
    }
    return state
}

describe('undo', () => {
    it('stops at an offer that asks a finished player back, once they have acted', () => {
        const table = trading()
        const target = () => latestPlayerUndoTarget(table.processed, 'ann')
        table.act('ben', { type: ActionType.FinishCities })
        table.act('ann', offer('ben', { wine: 1 }, {}))
        expect(target()?.type).toBe(ActionType.OfferTrade)
        table.act('ben', cart(table, 'ben', 0))
        expect(target()).toBeUndefined()
    })

    it('still takes back an offer to a player who was building anyway', () => {
        const table = trading()
        table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ben', cart(table, 'ben', 0))
        expect(latestPlayerUndoTarget(table.processed, 'ann')?.type).toBe(ActionType.OfferTrade)
    })

    it('leaves the offers of the others as they made them when one player takes theirs back', () => {
        const table = trading()
        table.edit((state) => {
            put(state.getPlayerState('ben').estate, BuildingType.Market, 0, 1, { manned: true })
            state.getPlayerState('ben').estate.goods = goods({ wood: 2 })
        })
        const [banked] = table.act('ann', {
            type: ActionType.TradeWithBank,
            give: [Good.Wood, Good.Wood],
            take: Good.Stone
        })
        const [offered] = table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ben', offer('cleo', { wood: 1 }, {}))
        table.act('ben', offer('ann', { wood: 1 }, {}))
        table.act('ben', { type: ActionType.WithdrawOffer, offerId: 'ben#1' })
        for (const target of [banked, offered]) {
            expect(withoutMovesOf(table, target).offers).toMatchObject([
                { id: 'ben#2', fromId: 'ben', toId: 'ann' }
            ])
        }
    })

    it('stops at the end of a player’s building once the refused player has acted on it', () => {
        const table = trading()
        table.act('ann', offer('ben', { wine: 1 }, {}))
        table.act('ann', { type: ActionType.FinishCities })
        table.act('ben', { type: ActionType.FinishCities })
        const target = () => latestPlayerUndoTarget(table.processed, 'ben')
        expect(target()?.type).toBe(ActionType.FinishCities)
        table.act('ann', { type: ActionType.RecallMan, buildingId: 'market-1' })
        expect(target()).toBeUndefined()
    })

    it('lets each player take back their own secret building while others build', () => {
        const table = building()
        table.act('ann', cart(table, 'ann', 0))
        table.act('ben', cart(table, 'ben', 0))
        expect(latestPlayerUndoTarget(table.processed, 'ann')?.type).toBe(ActionType.Build)
    })

    it('lets players who pollute at once undo without each other, but not across a wait', () => {
        const table = settled(3)
        table.edit((state) => {
            for (const player of state.players) player.estate.goods = goods({})
            const [near] = state.zone('ann')
            state.countryside.inns.push({ playerId: 'cleo', hex: near })
        })
        for (const playerId of ['ann', 'ben', 'cleo']) {
            table.act(playerId, { type: ActionType.FinishCities })
        }
        const pollute = (playerId: string) =>
            table.act(playerId, {
                type: ActionType.PlacePollution,
                hexes: pollutableHexes(table.hydrated, table.player(playerId)).slice(0, 3)
            })
        expect(table.state.activePlayerIds.toSorted()).toEqual(['ann', 'ben'])
        pollute('ann')
        const target = () => latestPlayerUndoTarget(table.processed, 'ann')
        expect(target()?.type).toBe(ActionType.PlacePollution)
        pollute('cleo')
        expect(target()).toBeUndefined()
    })

    it('stops at what an explorer turned over, which feeds the famine unless it is wine', () => {
        const table = building(2, { introductory: true })
        table.edit((state) => {
            const [player] = state.players
            put(player.estate, BuildingType.Explorer, 0, 1, { manned: true })
            const [near] = state.countryside.counters
            const beside = state.countryside.survey().adjacent(near)[0]
            state.countryside.inns.push({ playerId: 'ann', hex: beside })
        })
        for (const playerId of ['ann', 'ben']) {
            table.act(playerId, { type: ActionType.FinishCities })
        }
        expect(table.state.machineState).toBe(MachineState.Exploring)
        const [hex] = explorableHexes(table.hydrated, table.player('ann'))
        table.act('ann', { type: ActionType.Explore, hex })
        expect(table.state.discovered).toHaveLength(1)
        const wine = table.state.discovered[0] === Good.Wine
        expect(table.state.famine).toBe(wine ? 0 : 1)
        expect(latestPlayerUndoTarget(table.processed, 'ann')).toBeUndefined()
    })
})

function withWoodcutter() {
    const table = building()
    table.edit((state) => {
        put(state.players[0].estate, BuildingType.CartShop, 0, 1, { manned: true })
    })
    for (const playerId of ['ann', 'ben']) table.act(playerId, { type: ActionType.FinishCities })
    const state = table.hydrated
    const sites = producerSites(
        state.countryside.survey(),
        state.zone('ann'),
        ProducerKind.Woodcutter
    )
    const [{ hex }] = sites.toSorted((a, b) => b.stock.length - a.stock.length)
    table.act('ann', {
        type: ActionType.BuildProducer,
        kind: ProducerKind.Woodcutter,
        good: Good.Wood,
        hex
    })
    const [producer] = table.hydrated.countryside.producersOf('ann')
    const order = (hexes: readonly HexId[]) => ({
        type: ActionType.OrderHarvest,
        outOfTurn: true as const,
        supersedable: true as const,
        supersessionScope: 'producerId',
        producerId: producer.id,
        order: [...hexes]
    })
    return { table, producer, order }
}

it('takes a harvest order at any time, from anyone with goods left to order', () => {
    const { table, producer, order } = withWoodcutter()
    const wanted = loose(producer).slice(-1)
    table.act('ann', order(wanted))
    expect(isOrderHarvest(table.processed.at(-1))).toBe(true)
    expect(table.hydrated.countryside.producer(producer.id).order).toEqual(wanted)
})

it('lets a player change a harvest order in what they can see of the game', () => {
    const { table, producer, order } = withWoodcutter()
    const [one, other] = loose(producer)
    const [standing] = table.act('ann', order([one]))
    const outcome = replaceSupersededAction({
        engine,
        apiActions: AntiquityRuntime.apiActions,
        game: table.game,
        state: projected(table.state, ann),
        window: [standing],
        replacement: {
            ...unprocessed(standing),
            ...order([other]),
            id: 'instead',
            supersedesActionId: standing.id
        },
        perspective: ann
    })
    expect(outcome).toMatchObject({ kind: 'replace' })
})
