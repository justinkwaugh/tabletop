import { describe, expect, it } from 'vitest'
import { GameResult, assertExists } from '@tabletop/common'
import { isPlacePollution } from '../actions/burdens.js'
import {
    isCheckVictory,
    isHarvest,
    isSetOrderOfPlay,
    isSpoilGoods,
    isSufferFamine
} from '../actions/rounds.js'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { ProducerKind } from '../model/countryside.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { cleanSites, innSites, mannedCarts } from '../model/fieldwork.js'
import { loose } from '../model/harvest.js'
import { pollutableHexes } from '../model/pollution.js'
import { placeProducer, producerSites } from '../model/producers.js'
import { goods, put } from '../testing/position.js'
import { mannedHouses, settled } from '../testing/setup.js'
import type { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

type Change = (state: HydratedAntiquityGameState) => void

function afterBuilding(table: Table, change: Change): Table {
    table.edit(change)
    for (const playerId of [...table.state.activePlayerIds]) {
        table.act(playerId, { type: ActionType.FinishCities })
    }
    return table
}

const introductory = { introductory: true }

describe('a round', () => {
    it('orders the players by their travelling men, ties as they were', () => {
        const table = afterBuilding(settled(3), (state) => {
            for (const [playerId, carts, explorer] of [
                ['ann', 3, false],
                ['ben', 2, false],
                ['cleo', 2, true]
            ] as const) {
                const player = state.getPlayerState(playerId)
                mannedHouses(player, 4)
                for (let cart = 0; cart < carts; cart++) {
                    put(player.estate, BuildingType.CartShop, cart * 2, 1, { manned: true })
                }
                put(player.estate, BuildingType.Explorer, 0, 3, { manned: explorer })
            }
        })
        expect(table.last(isSetOrderOfPlay).metadata?.after).toEqual(['ben', 'ann', 'cleo'])
        expect(table.active).toBe('ben')
    })

    it('gives every player a cleaning and a free seed of their own', () => {
        const prepared = (change: Change) =>
            afterBuilding(settled(2), (state) => {
                for (const player of state.players) {
                    mannedHouses(player, 4)
                    player.estate.goods = goods({})
                }
                change(state)
            })

        const alchemy = prepared((state) => {
            for (const { estate, playerId } of state.players) {
                put(estate, BuildingType.Alchemy, 0, 1, { manned: true })
                state.countryside.pollute([...state.zone(playerId)].slice(0, 3))
            }
        })
        const [center] = cleanSites(alchemy.hydrated, alchemy.player('ann'))
        alchemy.act('ann', { type: ActionType.CleanLand, center })
        alchemy.act('ann', { type: ActionType.EndFieldTurn })
        expect(alchemy.state.activePlayerIds).toEqual(['ben'])

        const biology = prepared((state) => {
            for (const { estate } of state.players) {
                put(estate, BuildingType.Biology, 0, 1, { manned: true })
                put(estate, BuildingType.CartShop, 4, 1, { manned: true })
            }
        })
        const { countryside } = biology.hydrated
        const [farm] = producerSites(
            countryside.survey(),
            biology.hydrated.zone('ann'),
            ProducerKind.Farm
        )
        biology.act('ann', {
            type: ActionType.BuildProducer,
            kind: ProducerKind.Farm,
            good: Good.Grain,
            hex: farm.hex
        })
        biology.act('ann', { type: ActionType.EndFieldTurn })
        expect(biology.state.activePlayerIds).toEqual(['ben'])
    })

    it('waits for the end of a turn in the countryside, so that the harvest can be ordered', () => {
        const table = afterBuilding(settled(2), (state) => {
            const ann = state.getPlayerState('ann')
            mannedHouses(ann, 4)
            put(ann.estate, BuildingType.CartShop, 0, 1, { manned: true })
        })
        const state = table.hydrated
        const [site] = producerSites(
            state.countryside.survey(),
            state.zone('ann'),
            ProducerKind.Woodcutter
        )
        table.act('ann', {
            type: ActionType.BuildProducer,
            kind: ProducerKind.Woodcutter,
            good: Good.Wood,
            hex: site.hex
        })
        expect(table.active).toBe('ann')
        const [producer] = table.hydrated.countryside.producersOf('ann')
        const first = loose(producer).at(-1)
        assertExists(first, 'The woodcutter has a choice')
        table.act('ann', {
            type: ActionType.OrderHarvest,
            producerId: producer.id,
            order: [first],
            outOfTurn: true,
            supersedable: true,
            supersessionScope: 'producerId'
        })
        const processed = table.act('ann', { type: ActionType.EndFieldTurn })
        expect(processed.map(({ type }) => type)).toContain(ActionType.Harvest)
        expect(table.hydrated.countryside.producer(producer.id).stock).not.toContain(first)
        const ann = table.player('ann')
        expect(ann.estate.goods[Good.Wood]).toBe(1)
        expect(table.hydrated.men(ann)).toEqual({ total: 4, inField: 1, inCity: 0, free: 3 })
    })

    it('starts with the men where they were, but for those who opened a producer', () => {
        const table = afterBuilding(settled(2, introductory), (state) => {
            const ann = state.getPlayerState('ann')
            mannedHouses(ann, 5)
            for (const x of [0, 2, 4]) {
                put(ann.estate, BuildingType.CartShop, x, 1, { manned: true })
            }
            put(ann.estate, BuildingType.Brewery, 0, 3)
            put(ann.estate, BuildingType.Explorer, 0, 5, { manned: true })
            ann.estate.goods = goods({ wood: 1, grain: 1 })
        })
        const land = table.hydrated.countryside.survey()
        const [site] = producerSites(land, table.hydrated.zone('ann'), ProducerKind.Woodcutter)
        table.act('ann', {
            type: ActionType.BuildProducer,
            kind: ProducerKind.Woodcutter,
            good: Good.Wood,
            hex: site.hex
        })
        const [hex] = innSites(table.hydrated, table.player('ann'))
        table.act('ann', { type: ActionType.BuildInn, hex, payment: [Good.Grain] })
        expect(mannedCarts(table.player('ann'))).toHaveLength(1)
        table.act('ann', { type: ActionType.EndFieldTurn })
        if (table.state.machineState === MachineState.Exploring) {
            table.act('ann', { type: ActionType.SkipExploring })
        }
        expect(table.state.machineState).toBe(MachineState.BuildingCities)
        const ann = table.player('ann')
        const manned = ann.cities.buildings.filter((building) => building.manned)
        expect(manned.map(({ id }) => id)).toEqual(['cartShop-2', 'cartShop-3', 'explorer-1'])
        expect(table.hydrated.men(ann)).toEqual({ total: 5, inField: 1, inCity: 3, free: 1 })
    })

    it('spoils what the stores cannot hold and asks only where there is a choice', () => {
        const table = afterBuilding(settled(2), (state) => {
            const [ann, ben] = state.players
            for (const player of [ann, ben]) {
                mannedHouses(player, 4)
                put(player.estate, BuildingType.Storage, 0, 1, {
                    manned: true,
                    size: { width: 2, height: 1 }
                })
            }
            ann.estate.goods = goods({ stone: 5 })
            ben.estate.goods = goods({ stone: 2, grain: 2 })
        })
        expect(table.last(isSpoilGoods).metadata?.players).toMatchObject([
            { playerId: 'ann', kept: { stone: 2 }, lost: { stone: 3 } }
        ])
        expect(table.state.machineState).toBe(MachineState.StoringGoods)
        expect(table.state.activePlayerIds).toEqual(['ben'])
        const store = (keep: object) => ({ type: ActionType.StoreGoods, keep: goods(keep) })
        expect(() => table.act('ben', store({ stone: 1 }))).toThrow(/Choose 2/)
        table.act('ben', store({ stone: 1, grain: 1 }))
        expect(table.player('ben').estate.goods).toMatchObject({ stone: 1, grain: 1 })
    })

    it('takes three goods from every producer under forced labour, losing the first', () => {
        const table = afterBuilding(settled(2, introductory), (state) => {
            const ann = state.getPlayerState('ann')
            mannedHouses(ann, 6)
            put(ann.estate, BuildingType.ForcedLabour, 0, 1, { manned: true })
            const forest = [...state.countryside.survey().map.hexes.keys()]
            for (const size of [5, 2, 1]) {
                const stock = forest.splice(200, size)
                state.countryside.producers.push({
                    id: `wood-${size}`,
                    playerId: 'ann',
                    kind: ProducerKind.Woodcutter,
                    good: Good.Wood,
                    hex: stock[0],
                    stock
                })
            }
            ann.estate.goods = goods({})
        })
        const harvest = table.last(isHarvest).metadata?.players[0]
        expect(harvest?.producers).toMatchObject([
            { gained: 2, finished: false },
            { gained: 1, finished: true },
            { gained: 0, finished: true }
        ])
        expect(table.player('ann').estate.goods[Good.Wood]).toBe(3)
        expect(table.hydrated.countryside.producers.map(({ stock }) => stock.length)).toEqual([2])
    })

    it('gives San Giorgio a fish for every cathedral built, and lowers famine per fountain', () => {
        const table = settled(2, introductory)
        table.edit((state) => {
            state.famine = 3
            for (const player of state.players) {
                mannedHouses(player, 4)
                player.estate.goods = goods({ stone: 1, dye: 2 })
            }
        })
        const build = (playerId: string, building: BuildingType, x: number, extra = {}) =>
            table.act(playerId, {
                type: ActionType.Build,
                order: {
                    building,
                    placement: {
                        cityId: playerId === 'ann' ? 'city-2' : 'city-1',
                        x,
                        y: 1,
                        turn: 0
                    },
                    payment: [building === BuildingType.Fountain ? Good.Dye : Good.Stone],
                    ...extra
                }
            })
        build('ann', BuildingType.Cathedral, 0, { saint: Saint.Giorgio })
        build('ann', BuildingType.Fountain, 4)
        build('ann', BuildingType.Fountain, 5)
        build('ben', BuildingType.Cathedral, 0, { saint: Saint.Nicolo })
        table.act('ann', { type: ActionType.FinishCities })
        expect(table.state.famine).toBe(3)
        table.act('ben', { type: ActionType.FinishCities })
        expect(table.state.famine).toBe(1)
        expect(table.player('ann').estate.goods[Good.Fish]).toBe(2)
        expect(table.player('ben').estate.goods[Good.Fish]).toBe(0)
    })

    it('buries by famine less food and granary, on buildings only when no square is empty', () => {
        const table = afterBuilding(settled(2), (state) => {
            state.famine = 7
            const [ann, ben] = state.players
            for (const player of [ann, ben]) {
                mannedHouses(player, 4)
                player.estate.goods = goods({})
                put(player.estate, BuildingType.Granary, 0, 1)
                put(player.estate, BuildingType.Market, 4, 1, { manned: true })
            }
            const empty = ann.estate.emptySquares()
            ann.estate.graves = empty.slice(2)
        })
        expect(table.last(isSufferFamine).metadata?.players).toMatchObject([
            { playerId: 'ann', granary: true, graves: 4 },
            { playerId: 'ben', granary: true, graves: 4 }
        ])
        expect(table.state.machineState).toBe(MachineState.BuryingFamine)
        const { estate } = table.player('ann')
        const [first, second] = estate.emptySquares()
        const market = [
            { cityId: 'city-2', x: 4, y: 1 },
            { cityId: 'city-2', x: 5, y: 1 }
        ]
        const place = (squares: object[]) => ({ type: ActionType.PlaceGraves, squares })
        const house = { cityId: 'city-2', x: 0, y: 0 }
        expect(() => table.act('ann', place([first, ...market, house]))).toThrow(/empty squares/)
        expect(() => table.act('ann', place([first, second, market[0], house]))).toThrow(
            /cannot be placed/
        )
        table.act('ann', place([first, second, ...market]))
        expect(table.player('ann').estate.building('market-1').manned).toBe(false)
        table.act('ben', place(table.player('ben').estate.emptySquares().slice(0, 4)))
        expect(table.state.famine).toBe(8)
    })

    it('drops a player who has no room for a grave, and plays on without them', () => {
        const table = afterBuilding(settled(3), (state) => {
            state.famine = 1
            const ann = state.getPlayerState('ann')
            ann.estate.goods = goods({})
            ann.estate.graves = ann.estate.allSquares()
            for (const playerId of ['ben', 'cleo']) {
                state.getPlayerState(playerId).estate.goods = goods({ grain: 2 })
                put(state.getPlayerState(playerId).estate, BuildingType.House, 0, 0, { house: 1 })
                put(state.getPlayerState(playerId).estate, BuildingType.Storage, 0, 1, {
                    manned: true,
                    size: { width: 2, height: 1 }
                })
            }
        })
        expect(table.player('ann').eliminatedRound).toBe(1)
        expect(table.state.machineState).toBe(MachineState.Polluting)
        expect(table.state.activePlayerIds.toSorted()).toEqual(['ben', 'cleo'])
    })

    it('opens the land that the dump of a lost player guarded, in the same round', () => {
        const table = afterBuilding(settled(2), (state) => {
            state.famine = 10
            const [ann, ben] = state.players
            for (const player of [ann, ben]) player.estate.goods = goods({})
            put(ann.estate, BuildingType.House, 0, 0, { house: 1 })
            put(ann.estate, BuildingType.Dump, 0, 1, { manned: true })
            ann.estate.graves = ann.estate.emptySquares()
            const [near] = state.zone('ann')
            state.countryside.inns.push({ playerId: 'ben', hex: near })
        })
        expect(table.player('ann').eliminatedRound).toBe(1)
        table.act('ben', {
            type: ActionType.PlaceGraves,
            squares: table.player('ben').estate.emptySquares().slice(0, 10)
        })
        expect(table.state.machineState).toBe(MachineState.Polluting)
        const guarded = table.hydrated.zone('ann')
        const open = pollutableHexes(table.hydrated, table.player('ben'))
        expect(open.some((hex) => guarded.has(hex))).toBe(true)
    })
})

describe('pollution', () => {
    const quiet: Change = (state) => {
        for (const player of state.players) player.estate.goods = goods({})
    }

    it('lets players whose land lies apart pollute at the same time', () => {
        const table = afterBuilding(settled(3), quiet)
        expect(table.state.machineState).toBe(MachineState.Polluting)
        expect(table.state.activePlayerIds).toHaveLength(3)
    })

    it('makes a player wait for an earlier one who wants the same land', () => {
        const table = afterBuilding(settled(2), (state) => {
            quiet(state)
            const [near] = state.zone('ann')
            state.countryside.inns.push({ playerId: 'ben', hex: near })
        })
        expect(table.state.activePlayerIds).toEqual(['ann'])
        const place = (playerId: string) => ({
            type: ActionType.PlacePollution,
            hexes: pollutableHexes(table.hydrated, table.player(playerId)).slice(0, 3)
        })
        table.act('ann', place('ann'))
        expect(table.state.activePlayerIds).toEqual(['ben'])
        table.act('ben', place('ben'))
        expect(table.hydrated.countryside.polluted).toHaveLength(6)
        expect(table.hydrated.round()).toBe(2)
    })

    it('keeps others off the land around a manned dump', () => {
        const table = afterBuilding(settled(2), (state) => {
            quiet(state)
            const [ann] = state.players
            mannedHouses(ann, 4)
            put(ann.estate, BuildingType.Dump, 0, 1, { manned: true })
            const [near] = state.zone('ann')
            state.countryside.inns.push({ playerId: 'ben', hex: near })
        })
        const zone = table.hydrated.zone('ann')
        const allowed = pollutableHexes(table.hydrated, table.player('ben'))
        expect(allowed.length).toBeGreaterThan(0)
        expect(allowed.some((hex) => zone.has(hex))).toBe(false)
    })

    it('turns pollution without land into graves', () => {
        const table = afterBuilding(settled(2), (state) => {
            quiet(state)
            const land = [...state.zone('ann')]
            state.countryside.pollute(land.slice(1))
        })
        const placed = table.last(isPlacePollution)
        expect(placed).toMatchObject({ playerId: 'ann', metadata: { graves: 2 } })
        const squares = table.player('ann').estate.emptySquares().slice(0, 2)
        table.act('ann', { type: ActionType.PlaceGraves, squares })
        expect(table.player('ann').estate.graves).toHaveLength(2)
    })
})

describe('winning', () => {
    function judged(prepare: Change): Table {
        return afterBuilding(settled(2, introductory), prepare)
    }

    const collection = goods({
        grain: 3,
        olives: 3,
        sheep: 3,
        fish: 3,
        wine: 3,
        pearls: 3,
        dye: 3,
        gold: 3
    })

    it('needs a cathedral of the right saint, without graves', () => {
        const table = judged((state) => {
            const [ann, ben] = state.players
            put(ann.estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Christofori })
            put(ben.estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Christofori })
            ann.estate.goods = { ...collection }
            ben.estate.goods = { ...collection }
            ben.estate.graves.push({ cityId: ben.estate.cityIds[0], x: 1, y: 0 })
        })
        expect(table.state).toMatchObject({
            machineState: MachineState.EndOfGame,
            result: GameResult.Win,
            winningPlayerIds: ['ann']
        })
    })

    it('needs two conditions for Santa Maria', () => {
        const maria: Change = (state) => {
            const [ann] = state.players
            put(ann.estate, BuildingType.Cathedral, 0, 1, { saint: Saint.Maria })
            ann.estate.goods = { ...collection }
        }
        expect(judged(maria).state.result).toBeUndefined()
        const table = judged((state) => {
            maria(state)
            const [ann] = state.players
            ann.estate.cityIds.push('extra')
            for (let house = 1; house <= 20; house++) {
                put(ann.estate, BuildingType.House, house % 6, Math.floor(house / 6), {
                    house,
                    cityId: 'extra'
                })
            }
        })
        expect(table.last(isCheckVictory).metadata?.fulfilled).toMatchObject([
            { playerId: 'ann', conditions: [Saint.Nicolo, Saint.Christofori] }
        ])
    })

    it('encloses a rival for San Giorgio, and settles ties by empty land', () => {
        const table = judged((state) => {
            const [ann, ben] = state.players
            put(ann.estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Giorgio })
            put(ben.estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Christofori })
            ben.estate.goods = { ...collection }
            for (const hex of [...state.zone('ben')]) {
                if (state.countryside.survey().adjacent(hex).length === 6) {
                    state.countryside.inns.push({ playerId: 'ann', hex })
                }
            }
            state.countryside.pollute([...state.zone('ben')].slice(0, 4))
        })
        const verdict = table.last(isCheckVictory).metadata
        expect(verdict?.fulfilled.map(({ playerId }) => playerId).toSorted()).toEqual([
            'ann',
            'ben'
        ])
        const empty = new Map(verdict?.fulfilled.map((entry) => [entry.playerId, entry.empty]))
        expect(empty.get('ann')).toBeGreaterThan(empty.get('ben') ?? Infinity)
        expect(table.state.winningPlayerIds).toEqual(['ann'])
    })

    it('counts neither goods nor pollution as empty land in a tie', () => {
        const table = judged((state) => {
            for (const player of state.players) {
                put(player.estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Christofori })
                player.estate.goods = { ...collection }
            }
            const { countryside } = state
            const land = countryside.survey()
            const [site] = producerSites(land, state.zone('ann'), ProducerKind.Woodcutter).toSorted(
                (a, b) => b.stock.length - a.stock.length
            )
            placeProducer(countryside, land, 'ann', {
                kind: ProducerKind.Woodcutter,
                good: Good.Wood,
                hex: site.hex
            })
            for (const [playerId, left] of [
                ['ann', 4],
                ['ben', 6]
            ] as const) {
                const after = countryside.survey()
                const empty = [...state.zone(playerId)].filter((hex) => after.isEmpty(hex))
                countryside.pollute(empty.slice(left))
            }
        })
        expect(table.last(isCheckVictory).metadata?.fulfilled).toMatchObject([
            { playerId: 'ann', empty: 5 },
            { playerId: 'ben', empty: 6 }
        ])
        expect(table.state.winningPlayerIds).toEqual(['ben'])
    })

    it('has no winner when everyone is lost', () => {
        const table = afterBuilding(settled(2), (state) => {
            state.famine = 1
            for (const player of state.players) {
                player.estate.goods = goods({})
                player.estate.graves = player.estate.allSquares()
            }
        })
        expect(table.state).toMatchObject({ result: GameResult.Abandoned, winningPlayerIds: [] })
    })
})
