import type { RandomFunction } from '@tabletop/common'
import {
    GENRES,
    type Item,
    ITEMS,
    PRE_RELEASE_GOODS,
    type SomeStock,
    type Stock
} from '../components/goods.js'
import { ALL_SIDES, type Link, neighborAt } from '../components/hexes.js'
import { POPULARITY_MAX } from '../components/setup.js'
import { isParty, Role, tileDefinition, type TileId } from '../components/tiles.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { Network } from '../model/network.js'
import type { Town } from '../model/town.js'

export interface Move {
    type: ActionType
    fields: object
}

const WORTH: Record<Item, number> = {
    people: 1,
    beer: 0.8,
    chip: 0.6,
    computer: 2,
    script: 5,
    effects: 5,
    star: 5,
    action: 14,
    girlie: 14,
    sciFi: 14
}

export function chooseMove(state: HydratedCannesGameState, random: RandomFunction): Move {
    switch (state.machineState) {
        case MachineState.LayingTiles:
            return layOrGoOn(state, random)
        case MachineState.Networking:
            return improveNetwork(state)
        case MachineState.Producing:
            return produce(state, random)
        case MachineState.MovingShip: {
            const destinations = state.shipDestinations()
            const party = destinations[Math.floor(random() * destinations.length)]
            return { type: ActionType.MoveShip, fields: { tileId: party[0].tile.id } }
        }
        default:
            throw Error(`Nobody chooses in ${state.machineState}`)
    }
}

function layOrGoOn(state: HydratedCannesGameState, random: RandomFunction): Move {
    const { playerId } = state.turnHolder()
    if (state.mayLeaveTiles(playerId)) return improveNetwork(state)
    const player = state.turnHolder()
    const town = state.town()
    const network = state.network(playerId, town)
    const held = [
        ...(player.storedTile === undefined ? [] : [player.storedTile]),
        ...player.knownHand()
    ]
    const candidates = held.flatMap((tileId) =>
        town.openHexes().flatMap((hex) =>
            town.turnsAllowed(tileId, hex).map((turns) => {
                const neighbors = ALL_SIDES.map((side) => neighborAt(hex, side)).filter((near) =>
                    town.isBuilt(near)
                )
                const near = neighbors.filter((neighbor) => network.reachesHex(neighbor)).length
                const value = tileWorth(tileId, town) + near * 2 + neighbors.length + random() * 1.5
                return { value, fields: { tileId, hex, turns } }
            })
        )
    )
    candidates.sort((a, b) => b.value - a.value)
    return { type: ActionType.LayTile, fields: candidates[0].fields }
}

function tileWorth(tileId: TileId, town: Town): number {
    const tile = tileDefinition(tileId)
    if (tile.recipe) {
        const known = town.lots.some((lot) => lot.tile.recipe?.output === tile.recipe?.output)
        return known ? 3 : 7
    }
    if (tile.supply) {
        const known = town.lots.filter((lot) => lot.tile.supply?.good === tile.supply?.good)
        return tile.supply.amount * 2 + (known.length === 0 ? 5 : 0)
    }
    return tile.role ? 3 : isParty(tile) ? 2 : 0
}

function improveNetwork(state: HydratedCannesGameState): Move {
    const { playerId } = state.turnHolder()
    const player = state.turnHolder()
    const town = state.town()
    const rate = (rods: readonly Link[]) =>
        networkWorth(new Network(town, rods, state.cigars), player.schedule)
    let best: { value: number; move?: Move } = { value: rate(player.rods) }
    const consider = (rods: readonly Link[], move: Move) => {
        const value = rate(rods)
        if (value > best.value) best = { value, move }
    }
    if (state.turn.rods < 2) {
        if (player.rodsLeft() > 0) {
            for (const link of state.rodPlaces(playerId)) {
                consider([...player.rods, link], { type: ActionType.PlaceRod, fields: { link } })
            }
        } else {
            for (const from of state.looseRods(playerId)) {
                const rest = player.rods.filter((rod) => rod !== from)
                for (const to of state.rodPlacesWithout(playerId, from)) {
                    consider([...rest, to], { type: ActionType.MoveRod, fields: { from, to } })
                }
            }
        }
    }
    return best.move ?? { type: ActionType.StartProducing, fields: {} }
}

function networkWorth(network: Network, schedule: Stock): number {
    const lots = network.lots()
    const obtainable = new Set<Item>(ITEMS.filter((item) => schedule[item] > 0))
    let worth = 0
    for (const { tile } of lots) {
        worth += 0.3
        if (tile.supply) {
            obtainable.add(tile.supply.good)
            worth += WORTH[tile.supply.good] * tile.supply.amount
        }
        if (tile.role === Role.Agent) worth += 1
        if (tile.role === Role.Golf) worth += 1.5
        if (tile.role === Role.Reviewer) worth += 0.5
    }
    for (let grown = true; grown;) {
        grown = false
        for (const { tile } of lots) {
            const recipe = tile.recipe
            if (!recipe || obtainable.has(recipe.output)) continue
            const inputs = ITEMS.filter((item) => (recipe.inputs[item] ?? 0) > 0)
            if (!inputs.every((item) => obtainable.has(item))) continue
            obtainable.add(recipe.output)
            worth += WORTH[recipe.output]
            grown = true
        }
    }
    const movies = GENRES.reduce((sum, genre) => sum + schedule[genre], 0)
    if (network.reachesCannes()) {
        worth += movies * 25 + (GENRES.some((genre) => obtainable.has(genre)) ? 20 : 0.5)
    }
    return worth
}

function produce(state: HydratedCannesGameState, random: RandomFunction): Move {
    const player = state.turnHolder()
    const { playerId, schedule } = player
    const lots = state.network(playerId).lots()
    const makeable = lots
        .filter(({ tile }) => tile.recipe && state.canMake(playerId, tile.id))
        .sort((a, b) => outputWorth(b.tile.id) - outputWorth(a.tile.id))
    if (makeable.length > 0) {
        return { type: ActionType.Make, fields: { tileId: makeable[0].tile.id } }
    }
    const movies = state.moviesReady(playerId)
    if (state.canReleaseMovies(playerId, movies)) {
        const genre = GENRES.find(
            (one) => movies[one] > 0 && state.popularity[one] < POPULARITY_MAX
        )
        if (genre && state.canTreatReviewer(playerId, genre)) {
            return { type: ActionType.TreatReviewer, fields: { genre } }
        }
        return { type: ActionType.ReleaseMovies, fields: { movies } }
    }
    if (state.mayPlaceCigar(playerId)) {
        const places = state.cigarPlaces(playerId)
        if (places.length > 0) {
            const link = places[Math.floor(random() * places.length)]
            return { type: ActionType.PlaceCigar, fields: { link } }
        }
    }
    const shown = PRE_RELEASE_GOODS.find((good) => schedule[good] > 1)
    if (shown && state.isAboard(playerId)) {
        return { type: ActionType.ShowPreRelease, fields: { good: shown } }
    }
    return {
        type: ActionType.EndTurn,
        fields: { discards: leastWorth(schedule, player.goodsOverRoom()) }
    }
}

function outputWorth(tileId: TileId): number {
    const output = tileDefinition(tileId).recipe?.output
    return output === undefined ? 0 : WORTH[output]
}

function leastWorth(schedule: Stock, count: number): SomeStock {
    const discards: SomeStock = {}
    const items = ITEMS.flatMap((item) => Array.from({ length: schedule[item] }, () => item))
    items.sort((a, b) => WORTH[a] - WORTH[b])
    for (const item of items.slice(0, count)) discards[item] = (discards[item] ?? 0) + 1
    return discards
}
