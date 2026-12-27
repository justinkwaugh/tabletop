import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import { BUILDINGS, BuildingType } from '../components/buildings.js'
import { canPayWith, paymentProblem, plainCost, type Cost } from '../components/costs.js'
import { Good, countGoods, removeGoods } from '../components/goods.js'
import { HOUSE_NUMBERS, houseCost } from '../components/houses.js'
import { Saint } from '../components/saints.js'
import { HOSPITAL_CLEARS } from '../components/setup.js'
import type { BuiltBuilding, HydratedCityPlan } from './cityPlan.js'
import {
    HydratedEstate,
    Placement,
    StorageSize,
    buildingSquares,
    copyEstate,
    piecesIn,
    sameSquare,
    squareKey,
    type Building,
    type Square
} from './estate.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export type BuildOrder = Type.Static<typeof BuildOrder>
export const BuildOrder = Type.Object({
    building: Type.Enum(BuildingType),
    placement: Placement,
    payment: Type.Array(Type.Enum(Good)),
    house: Type.Optional(Type.Integer()),
    size: Type.Optional(StorageSize),
    saint: Type.Optional(Type.Enum(Saint)),
    free: Type.Optional(Type.Literal(true))
})

export type BuildChoice = Pick<BuildOrder, 'building' | 'house' | 'size' | 'saint' | 'free'>

export function relaxedCost(estate: HydratedEstate, cost: Cost): Cost {
    return estate.works(BuildingType.Philosophy) ? plainCost(cost) : cost
}

export function costOf(estate: HydratedEstate, choice: BuildChoice): Cost {
    if (choice.free) return {}
    if (choice.building !== BuildingType.House) {
        return relaxedCost(estate, BUILDINGS[choice.building].cost)
    }
    assertExists(choice.house, 'A house has a number')
    return relaxedCost(estate, houseCost(choice.house))
}

export function housesToBuild(estate: HydratedEstate): number[] {
    const built = estate.houseNumbers()
    return HOUSE_NUMBERS.filter((house) => !built.includes(house))
}

export function mayBeFree(
    estate: HydratedEstate,
    freeHousesBelow: readonly number[],
    house: number
): boolean {
    return estate.hasGiftOf(Saint.Nicolo) && freeHousesBelow.some((limit) => house < limit)
}

function storageProblem(size: StorageSize | undefined): string | undefined {
    if (!size) return 'Choose how large the storage is'
    if (size.width < 1 || size.height < 1) return 'A storage needs room'
    return (size.width * size.height) % 2 === 0
        ? undefined
        : 'A storage is laid out of pieces two squares long'
}

function houseProblem(player: HydratedAntiquityPlayerState, choice: BuildChoice) {
    if (choice.house === undefined || !HOUSE_NUMBERS.includes(choice.house)) {
        return 'Choose which house to build'
    }
    const estate = player.cities
    if (estate.houseNumbers().includes(choice.house)) return 'You have already built that house'
    if (choice.free && !mayBeFree(estate, player.plan?.freeHousesBelow ?? [], choice.house)) {
        return 'San Nicolo gives you no free house of that number'
    }
    return undefined
}

export function choiceProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    choice: BuildChoice
): string | undefined {
    const { building } = choice
    if (building === BuildingType.House) return houseProblem(player, choice)
    if (choice.house !== undefined || choice.free) return 'Only houses have a number'
    if (!player.cities.mayStillBuild(building)) return 'You can build that only once'
    if ((building === BuildingType.Cathedral) !== (choice.saint !== undefined)) {
        return 'A cathedral, and only a cathedral, is dedicated to a saint'
    }
    if (building === BuildingType.Storage) {
        const problem = storageProblem(choice.size)
        if (problem) return problem
    } else if (choice.size) return 'Only a storage has a size of your choice'
    return state.supplyFor(player, building) < piecesIn({ type: building, size: choice.size })
        ? 'There are not enough of those left'
        : undefined
}

export function buildProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    order: BuildOrder
): string | undefined {
    const estate = player.cities
    return (
        choiceProblem(state, player, order) ??
        estate.placementProblem({ type: order.building, size: order.size }, order.placement) ??
        canPayWith(costOf(estate, order), order.payment, estate.goods)
    )
}

export function build(plan: HydratedCityPlan, order: BuildOrder): Building {
    const { estate, work } = plan
    removeGoods(estate.goods, countGoods(order.payment))
    const { building: type, house, size, saint } = order
    if (house !== undefined) useNicolo(plan, house, order.free === true)
    const { cityId, x, y, turn } = order.placement
    const id = estate.newBuildingId(type, house)
    const building: Building = {
        id,
        type,
        manned: false,
        cityId,
        x,
        y,
        turn,
        ...(house !== undefined ? { house } : {}),
        ...(size ? { size: { ...size } } : {}),
        ...(saint ? { saint } : {})
    }
    estate.buildings.push(building)
    work.built.push({ buildingId: id, payment: [...order.payment] })
    return building
}

// The dearer of two houses is the one paid for, so each house paid for brings a free one with a
// lower number (rulebook, city building).
function useNicolo(plan: HydratedCityPlan, house: number, free: boolean) {
    if (!free) {
        if (plan.estate.hasGiftOf(Saint.Nicolo)) plan.freeHousesBelow.push(house)
        return
    }
    const closest = Math.min(...plan.freeHousesBelow.filter((limit) => house < limit))
    plan.freeHousesBelow.splice(plan.freeHousesBelow.indexOf(closest), 1)
}

export function manProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    building: Building
): string | undefined {
    if (!BUILDINGS[building.type].takesMan) return 'That building needs no man'
    if (building.manned) return 'A man is already at work there'
    if (!player.cities.isSound(building)) return 'Clear its graves first'
    return state.men(player).free > 0 ? undefined : 'You have no man free'
}

function neededPhilosophy({ type, house, payment }: BuiltBuilding): boolean {
    if (payment.length === 0) return false
    const cost =
        type === BuildingType.House && house !== undefined ? houseCost(house) : BUILDINGS[type].cost
    return paymentProblem(cost, payment) !== undefined
}

function usedTypes(plan: HydratedCityPlan): BuildingType[] {
    const { deals, gravesCleared, razed } = plan.work
    return [
        ...(deals.length > 0 || plan.hostedTrade ? [BuildingType.Market] : []),
        ...(gravesCleared > 0 ? [BuildingType.Hospital] : []),
        ...(razed ? [BuildingType.Theology] : []),
        ...(plan.built().some(neededPhilosophy) ? [BuildingType.Philosophy] : [])
    ]
}

// Our reading: a man can be taken off until his work has been put to use (rulings.md).
export function recallProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    building: Building
): string | undefined {
    if (!building.manned) return 'There is no man at work there'
    const { playerId, plan } = player
    if (
        building.type === BuildingType.Market &&
        state.offers.some(({ fromId, market }) => fromId === playerId && market)
    ) {
        return 'An offer of yours needs a man at the Market'
    }
    if (!plan) return undefined
    const without = new HydratedEstate(copyEstate(plan.estate))
    without.building(building.id).manned = false
    return usedTypes(plan).every((type) => without.works(type))
        ? undefined
        : 'He has done his work there this round'
}

export function gravesToClear(plan: HydratedCityPlan | undefined): number {
    return HOSPITAL_CLEARS - (plan?.work.gravesCleared ?? 0)
}

export function clearProblem(
    player: HydratedAntiquityPlayerState,
    squares: readonly Square[]
): string | undefined {
    const estate = player.cities
    if (!estate.works(BuildingType.Hospital)) return 'You need a man in the Hospital'
    if (squares.length === 0) return 'Choose the graves to clear'
    if (new Set(squares.map(squareKey)).size < squares.length) return 'Choose each grave once'
    if (!squares.every((square) => estate.hasGrave(square))) return 'There is no grave there'
    return squares.length > gravesToClear(player.plan)
        ? `The Hospital clears only ${HOSPITAL_CLEARS} graves a round`
        : undefined
}

export function razeProblem(player: HydratedAntiquityPlayerState): string | undefined {
    const estate = player.cities
    const { cathedral } = estate
    if (!cathedral) return 'You have no cathedral'
    if (!estate.works(BuildingType.Theology)) return 'You need the Faculty of Theology at work'
    if (cathedral.saint === Saint.Maria) return 'A cathedral of Santa Maria cannot be razed'
    if (!estate.isSound(cathedral)) return 'A cathedral with graves cannot be razed'
    return player.plan?.work.razed ? 'You have already razed a cathedral this round' : undefined
}

export type BuildingMove = Type.Static<typeof BuildingMove>
export const BuildingMove = Type.Object({ buildingId: Type.String(), placement: Placement })

function movedBuildings(estate: HydratedEstate, moves: readonly BuildingMove[]): Building[] {
    return estate.buildings.map((building) => {
        const move = moves.find(({ buildingId }) => buildingId === building.id)
        return move ? { ...building, ...move.placement } : building
    })
}

export function carriedGraves(estate: HydratedEstate, moves: readonly BuildingMove[]): Square[] {
    const moved = movedBuildings(estate, moves)
    return estate.graves.map((grave) => {
        const before = estate.buildingAt(grave)
        if (!before) return { ...grave }
        const after = moved.find(({ id }) => id === before.id)
        assertExists(after, `Building ${before.id} is still there`)
        const index = buildingSquares(before).findIndex((square) => sameSquare(square, grave))
        const square = buildingSquares(after)[index]
        assertExists(square, 'A building keeps its shape')
        return square
    })
}

function gravesOnBuildings(estate: HydratedEstate, moves: readonly BuildingMove[]): Square[] {
    return carriedGraves(estate, moves).filter((_grave, index) => {
        const before = estate.graves[index]
        return before !== undefined && estate.buildingAt(before) !== undefined
    })
}

export function rearrangeProblem(
    player: HydratedAntiquityPlayerState,
    moves: readonly BuildingMove[],
    graves: readonly Square[]
): string | undefined {
    const estate = player.cities
    if (!estate.hasGiftOf(Saint.Barbara)) return 'Only Santa Barbara rearranges a city'
    const ids = estate.buildings.map(({ id }) => id)
    if (!moves.every(({ buildingId }) => ids.includes(buildingId))) return 'No such building'
    if (new Set(moves.map(({ buildingId }) => buildingId)).size < moves.length) {
        return 'Move each building once'
    }
    const covered = movedBuildings(estate, moves).flatMap(buildingSquares)
    if (![...covered, ...graves].every((square) => estate.contains(square))) {
        return 'It does not fit inside the city there'
    }
    if (new Set(covered.map(squareKey)).size < covered.length) return 'Buildings cannot overlap'
    if (graves.length !== estate.graves.length) return 'Every grave stays in your cities'
    if (new Set(graves.map(squareKey)).size < graves.length) {
        return 'A square has room for one grave'
    }
    const built = new Set(covered.map(squareKey))
    const carried = new Set(gravesOnBuildings(estate, moves).map(squareKey))
    return graves.every((grave) => !built.has(squareKey(grave)) || carried.has(squareKey(grave)))
        ? undefined
        : 'A grave cannot be put on a building'
}

export function rearrange(
    plan: HydratedCityPlan,
    moves: readonly BuildingMove[],
    graves: readonly Square[]
) {
    const { estate, work } = plan
    for (const { buildingId, placement } of moves) {
        const { cityId, x, y, turn } = placement
        Object.assign(estate.building(buildingId), { cityId, x, y, turn })
    }
    estate.graves = graves.map((grave) => ({ ...grave }))
    work.rearranged = true
}

export function raze(plan: HydratedCityPlan): Saint {
    const { estate, work } = plan
    const { cathedral } = estate
    const saint = cathedral?.saint
    assert(cathedral && saint, 'There is a cathedral to raze')
    const paid = work.built.find(({ buildingId }) => buildingId === cathedral.id)
    work.built = work.built.filter((record) => record !== paid)
    work.razed = { saint, ...(paid ? { paidThisRound: paid.payment } : {}) }
    estate.buildings = estate.buildings.filter(({ id }) => id !== cathedral.id)
    return saint
}
