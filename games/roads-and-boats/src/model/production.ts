import * as Type from 'typebox'
import { assert, assertExists, type Prng } from '@tabletop/common'
import { BuildingType, PRIMARY_PRODUCTS, isPrimary } from '../components/buildings.js'
import { Good, WOOD, countIn, timesGoods, totalIn, Goods } from '../components/goods.js'
import { Module } from '../components/modules.js'
import type { Ore } from '../components/mines.js'
import {
    GOODS_RECIPES,
    TRANSPORTER_RECIPES,
    UNATTENDED_ORDER,
    batchesPerTurn,
    type GoodsRecipe,
    type Ingredient
} from '../components/recipes.js'
import { RESEARCH_COST } from '../components/research.js'
import { Terrain } from '../components/terrain.js'
import { crewAt, joinedBanks } from './access.js'
import type { Building, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { PlaceId, tileOf, type Land } from './land.js'
import {
    asIngredients,
    meetsIngredients,
    paidGoods,
    pay,
    paymentProblem,
    isPlaceHolder,
    sourcesAt,
    suggestPayment,
    timesCovered,
    type HolderId,
    type Payment
} from './payment.js'
import { addStack, plain, type Stack } from './stacks.js'
import type { TileId } from './tiles.js'
import { loadProblem } from './transfer.js'
import { isCaravan, roomOn } from './transporter.js'
import { TransporterKind } from '../components/transporters.js'

type State = HydratedRoadsAndBoatsGameState

export function batchesInAll(state: State, { type, place }: Building): number {
    const isDoubled = !isPrimary(type) && state.managed.includes(tileOf(place))
    return batchesPerTurn(type) * (isDoubled ? 2 : 1)
}

export function batchesLeft(state: State, building: Building): number {
    return batchesInAll(state, building) - building.batchesMade
}

export function recipesOf(building: Building): readonly GoodsRecipe[] {
    return GOODS_RECIPES[building.type] ?? []
}

function recipeFor(building: Building, good: Good): GoodsRecipe | undefined {
    return recipesOf(building).find(({ output }) => output.good === good)
}

export type ProduceOrder = {
    readonly playerId: string
    readonly buildingId: string
    readonly good: Good
    readonly payment: Payment
    readonly to: HolderId
}

export function produceProblem(
    state: State,
    order: ProduceOrder,
    land: Land = state.land()
): string | undefined {
    const building = state.building(order.buildingId)
    const recipe = recipeFor(building, order.good)
    if (recipe === undefined) return 'That building does not make goods'
    const crew = crewAt(state, order.playerId, building.place, land)
    if (crew.length === 0) return 'You have no transporter there'
    if (batchesLeft(state, building) < 1) return 'The factory can make no more this turn'
    const problem = paymentProblem(state, order.playerId, building.place, order.payment, land)
    if (problem) return problem
    if (!meetsIngredients(paidGoods(order.payment), recipe.inputs)) {
        return 'Those are not the goods it needs'
    }
    if (isPlaceHolder(order.to)) {
        if (!joinedBanks(state, building.place, land).includes(order.to)) {
            return 'The goods cannot be put there'
        }
        return building.type === BuildingType.PearlFishery ? 'Pearls must be loaded' : undefined
    }
    const loader = crew.find(({ id }) => id === order.to)
    if (loader === undefined) return 'That transporter is not there'
    const paid = order.payment.find(({ from }) => from === loader.id)?.goods ?? []
    // What does not fit is put on the tile, but nothing can lie at a pearl fishery (designer, forum
    // thread 3676629).
    const all = building.type === BuildingType.PearlFishery || isCaravan(loader)
    const made = outputOf(recipe)
    const least = all ? made : [{ good: recipe.output.good, count: 1 }]
    return loadProblem(state, loader, least, paid)
}

function outputOf({ output }: GoodsRecipe, times = 1): Goods {
    return [{ good: output.good, count: output.count * times }]
}

export function produce(state: State, order: ProduceOrder): Goods {
    const building = state.building(order.buildingId)
    const recipe = recipeFor(building, order.good)
    assertExists(recipe, 'That building does not make goods')
    const made = outputOf(recipe)
    pay(state, order.payment)
    building.batchesMade += 1
    unload(state, newStacks(made), order.to, building.place)
    return made
}

function newStacks(made: Goods): Stack[] {
    return made.map((goods) => (goods.good === Good.Manager ? { ...goods, fresh: true } : goods))
}

function unload(state: State, made: readonly Stack[], to: HolderId, place: PlaceId) {
    if (isPlaceHolder(to)) return state.drop(to, made)
    const transporter = state.transporter(to)
    for (const stack of made) {
        const loaded = Math.min(stack.count, roomOn(transporter))
        if (loaded > 0) addStack(transporter.cargo, { ...stack, count: loaded })
        if (stack.count > loaded) {
            state.drop(place, [{ ...stack, count: stack.count - loaded }])
        }
    }
}

export type Offer = {
    readonly building: Building
    readonly recipe: GoodsRecipe
    readonly times: number
}

export function offersAt(
    state: State,
    playerId: string,
    building: Building,
    land: Land = state.land()
): Offer[] {
    const left = batchesLeft(state, building)
    if (left <= 0) return []
    const sources = sourcesAt(state, playerId, building.place, land)
    const goods = sources.flatMap((source) => source.goods)
    return recipesOf(building).flatMap((recipe) => {
        const times = Math.min(left, timesCovered(goods, recipe.inputs))
        return times > 0 ? [{ building, recipe, times }] : []
    })
}

export type Made = Type.Static<typeof Made>
export const Made = Type.Object({
    buildingId: Type.String(),
    type: Type.Enum(BuildingType),
    place: PlaceId,
    goods: Goods
})

export type Wasted = Type.Static<typeof Wasted>
export const Wasted = Type.Object({
    type: Type.Optional(Type.Enum(BuildingType)),
    place: PlaceId,
    goods: Goods
})

export type Unattended = { readonly made: Made[]; readonly wasted: Wasted[] }

export function joinUnattended(runs: readonly Unattended[]): Unattended {
    return {
        made: runs.flatMap(({ made }) => made),
        wasted: runs.flatMap(({ wasted }) => wasted)
    }
}

// Whatever lies on the ground of a tile after its players are done goes into the factories
// (rulebook, Goods on the tile).
export function runUnattended(state: State, tile: TileId, land: Land = state.land()): Unattended {
    const factories = state
        .buildingsOn(tile)
        .toSorted((a, b) => UNATTENDED_ORDER.indexOf(a.type) - UNATTENDED_ORDER.indexOf(b.type))
    return joinUnattended([
        ...factories.map((building) => runFactory(state, building, land)),
        ...land.banks(tile).map((place) => wasteResearch(state, place, land))
    ])
}

export function runsUnattended(state: State, tile: TileId, land: Land = state.land()): boolean {
    const research = land
        .banks(tile)
        .some((place) => timesCovered(groundAt(state, place, land), RESEARCH_INPUTS) > 0)
    return (
        research ||
        state.buildingsOn(tile).some((building) => {
            const goods = groundAt(state, building.place, land)
            return unattendedInputs(building).some(
                (inputs) => Math.min(batchesLeft(state, building), timesCovered(goods, inputs)) > 0
            )
        })
    )
}

function unattendedInputs(building: Building): (readonly Ingredient[])[] {
    if (building.type === BuildingType.PearlFishery) return []
    const transporters = TRANSPORTER_RECIPES[building.type]
    return [
        ...recipesOf(building).map(({ inputs }) => inputs),
        ...(transporters && !transporters.fromDonkey ? [transporters.inputs] : [])
    ]
}

function groundAt(state: State, place: PlaceId, land: Land): Goods {
    return plain(joinedBanks(state, place, land).flatMap((bank) => state.goodsAt(bank)))
}

export function runFactory(state: State, building: Building, land: Land): Unattended {
    const { id: buildingId, type, place } = building
    const run: Unattended = { made: [], wasted: [] }
    if (type === BuildingType.PearlFishery) return run
    const spend = (inputs: readonly Ingredient[]) => {
        const times = Math.min(
            batchesLeft(state, building),
            timesCovered(groundAt(state, place, land), inputs)
        )
        if (times > 0) building.batchesMade += times
        return { times, goods: spendGround(state, place, inputs, times, land) }
    }
    const transporters = TRANSPORTER_RECIPES[type]
    if (transporters && !transporters.fromDonkey) {
        const { times, goods } = spend(transporters.inputs)
        if (times > 0) run.wasted.push({ type, place, goods })
    }
    for (const recipe of recipesOf(building)) {
        const { times } = spend(recipe.inputs)
        if (times <= 0) continue
        const goods = outputOf(recipe, times)
        state.drop(place, newStacks(goods))
        run.made.push({ buildingId, type, place, goods })
    }
    return run
}

function spendGround(
    state: State,
    place: PlaceId,
    inputs: readonly Ingredient[],
    times: number,
    land: Land
): Goods {
    if (times <= 0) return []
    const sources = joinedBanks(state, place, land).map((from) => ({
        from,
        goods: plain(state.goodsAt(from))
    }))
    const payment = unattendedPayment(sources, inputs, times)
    pay(state, payment)
    return paidGoods(payment)
}

function unattendedPayment(
    sources: Parameters<typeof suggestPayment>[0],
    ingredients: readonly Ingredient[],
    times: number
): Payment {
    const boardsFirst = ingredients.map(({ goods, count }) => ({
        goods: goods.toReversed(),
        count
    }))
    const payment = suggestPayment(sources, boardsFirst, times)
    assert(payment !== undefined, 'The goods on the tile cover what the factory makes')
    return payment
}

const RESEARCH_INPUTS = asIngredients(RESEARCH_COST)

function wasteResearch(state: State, place: PlaceId, land: Land): Unattended {
    const times = timesCovered(groundAt(state, place, land), RESEARCH_INPUTS)
    const goods = spendGround(state, place, RESEARCH_INPUTS, times, land)
    return { made: [], wasted: times > 0 ? [{ place, goods }] : [] }
}

export function leavesOreToChance({ solo, buildings }: State): boolean {
    return !solo && buildings.some(({ ore }) => ore !== undefined && ore.gold > 0 && ore.iron > 0)
}

export function drawOre(
    ore: Ore,
    solo: boolean,
    random: () => Prng
): Good.Gold | Good.Iron | undefined {
    const total = ore.gold + ore.iron
    if (total === 0) return undefined
    const gold = solo ? ore.gold >= ore.iron : random().randInt(total) < ore.gold
    if (gold) ore.gold -= 1
    else ore.iron -= 1
    return gold ? Good.Gold : Good.Iron
}

export function primaryOutput(
    state: State,
    building: Building,
    powered: boolean,
    random: () => Prng
): Goods {
    const times = powered ? 2 : 1
    if (building.type === BuildingType.Mine) {
        const { ore } = building
        assert(ore !== undefined, 'A mine holds ore')
        const drawn = Array.from({ length: times }, () => {
            const good = drawOre(ore, state.solo, random)
            return good === undefined ? [] : [{ good, count: 1 }]
        }).flat()
        return drawn.length === 2 && drawn[0].good === drawn[1].good
            ? [{ good: drawn[0].good, count: 2 }]
            : drawn
    }
    const good = PRIMARY_PRODUCTS[building.type]
    if (good === undefined) return []
    if (building.type === BuildingType.Quarry && makesMarble(state, tileOf(building.place))) {
        return timesGoods([{ good: Good.Marble, count: 1 }], times)
    }
    return [{ good, count: times }]
}

export const STONES_FOR_MARBLE = 3

// A quarry with three stones on its tile and no marble makes marble (&Cetera, Marble).
function makesMarble(state: State, tile: TileId): boolean {
    if (!state.plays(Module.Art)) return false
    const goods = [
        ...state.goodsOn(tile),
        ...state.transportersOn(tile).flatMap(({ cargo }) => cargo)
    ]
    return countIn(goods, Good.Stone) >= STONES_FOR_MARBLE && countIn(goods, Good.Marble) === 0
}

export function gridFrom(state: State, place: PlaceId, land: Land = state.land()): PlaceId[] {
    const joined = [...joinedBanks(state, place, land)]
    for (let index = 0; index < joined.length; index++) {
        const from = joined[index]
        for (const lane of land.lanes(tileOf(from))) {
            if (lane.from !== from || !state.powerLines.includes(lane.id)) continue
            if (!lane.bridges.every((bridge) => state.bridges.includes(bridge))) continue
            for (const bank of joinedBanks(state, lane.to, land)) {
                if (!joined.includes(bank)) joined.push(bank)
            }
        }
    }
    return joined
}

export function plantFuel(state: State, plant: Building, land: Land = state.land()) {
    const banks = joinedBanks(state, plant.place, land)
    for (const good of WOOD) {
        const from = banks.find((bank) => countIn(state.goodsAt(bank), good) > 0)
        if (from !== undefined) return { from, goods: [{ good, count: 1 }] }
    }
    return undefined
}

// Exactly two animals alone on a pasture, wherever on it they are (rulebook, Livestock).
export function hasGeesePair(state: State, land: Land, tile: TileId): boolean {
    if (!mayBreedOn(state, land, tile) || state.transportersOn(tile).length > 0) return false
    const goods = state.goodsOn(tile)
    if (totalIn(goods) !== 2 || countIn(goods, Good.Goose) !== 2) return false
    const places = Object.keys(state.ground).filter(
        (place) => tileOf(place) === tile && state.goodsAt(place).length > 0
    )
    return places.every((place) => joinedBanks(state, places[0], land).includes(place))
}

function mayBreedOn(state: State, land: Land, tile: TileId): boolean {
    const terrain = land.terrain(tile)
    return (
        (terrain === Terrain.Pasture || terrain === Terrain.City) &&
        state.buildingsOn(tile).length === 0
    )
}

export function donkeyPair(state: State, land: Land, tile: TileId, playerId: string): boolean {
    if (!mayBreedOn(state, land, tile) || totalIn(state.goodsOn(tile)) > 0) return false
    const animals = state.transportersOn(tile)
    return (
        animals.length === 2 &&
        animals.every(
            (animal) =>
                animal.kind === TransporterKind.Donkey &&
                animal.playerId === playerId &&
                animal.cargo.length === 0 &&
                animal.aboard === undefined
        ) &&
        joinedBanks(state, animals[0].place, land).includes(animals[1].place)
    )
}
