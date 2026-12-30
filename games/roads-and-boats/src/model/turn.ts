import { PlanStanding } from '@tabletop/common'
import * as Type from 'typebox'
import { BuildingType, isPrimary } from '../components/buildings.js'
import { Good, Goods, WOOD, countIn } from '../components/goods.js'
import { crewAt, joinedBanks } from './access.js'
import { producersOn } from './conflicts.js'
import type { Building, Firing, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { PlaceId, tileOf, type Land } from './land.js'
import { isPaused } from './order.js'
import { pay, type HolderId } from './payment.js'
import { Phase, phaseAfter } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import {
    Made,
    Wasted,
    gridFrom,
    hasGeesePair,
    joinUnattended,
    plantFuel,
    primaryOutput,
    runFactory,
    runUnattended,
    type Unattended
} from './production.js'
import { plain } from './stacks.js'
import { TileId } from './tiles.js'
import { contentsOf } from './transfer.js'

type State = HydratedRoadsAndBoatsGameState

export type TurnReport = Type.Static<typeof TurnReport>
export const TurnReport = Type.Object({
    turn: Type.Integer(),
    burned: Type.Array(Type.Object({ place: PlaceId, good: Type.Enum(Good) })),
    output: Type.Array(Made),
    bred: Type.Array(TileId),
    unattended: Type.Array(Made),
    wasted: Type.Array(Wasted)
})

function plantsOf(state: State): Building[] {
    return state.buildings.filter(({ type }) => type === BuildingType.PowerPlant)
}

export function poweredBy(state: State, plant: Building, land: Land = state.land()): Building[] {
    const grid = gridFrom(state, plant.place, land)
    return state.buildings.filter(({ type, place }) => isPrimary(type) && grid.includes(place))
}

export type Fuel = { readonly from: HolderId; readonly good: Good }

// In a city with a sawmill, whoever stands there can keep the wood for it (&Cetera, City).
function isCrewsChoice(state: State, { place }: Building): boolean {
    const tile = tileOf(place)
    return (
        state.buildingsOn(tile).some(({ type }) => type === BuildingType.Sawmill) &&
        state.transportersOn(tile).length > 0
    )
}

export function fuelFor(
    state: State,
    playerId: string,
    plant: Building,
    land: Land = state.land()
): Fuel[] {
    const crew = crewAt(state, playerId, plant.place, land)
    if (crew.length === 0) return []
    const banks = isCrewsChoice(state, plant) ? joinedBanks(state, plant.place, land) : []
    return [...banks, ...crew.map(({ id }) => id)].flatMap((from) =>
        WOOD.filter((good) => countIn(contentsOf(state, from), good) > 0).map((good) => ({
            from,
            good
        }))
    )
}

function burnsByItself(state: State, plant: Building, land: Land) {
    return isCrewsChoice(state, plant) ? undefined : plantFuel(state, plant, land)
}

// Wood on the tile is burned of its own accord. Wood on a transporter only if its owner says so
// (&Cetera, Firing up the plant).
export function plantsToAskFor(state: State): Firing[] {
    const land = state.land()
    return plantsOf(state)
        .filter(
            (plant) =>
                burnsByItself(state, plant, land) === undefined &&
                poweredBy(state, plant, land).length > 0
        )
        .map((plant) => ({
            plantId: plant.id,
            asked: state
                .inOrder()
                .filter(({ playerId }) => fuelFor(state, playerId, plant, land).length > 0)
                .map(({ playerId }) => playerId)
        }))
        .filter(({ asked }) => asked.length > 0)
}

// Nobody is asked about a plant whose producers have their power already, or without wood for it.
export function dropNeedlessPlants(state: State) {
    const land = state.land()
    const powered = plantsOf(state)
        .filter(
            (plant) =>
                state.fired.includes(plant.id) || burnsByItself(state, plant, land) !== undefined
        )
        .flatMap((plant) => poweredBy(state, plant, land))
    state.firing = state.firing.flatMap(({ plantId, asked }) => {
        const plant = state.building(plantId)
        const able = asked.filter((id) => fuelFor(state, id, plant, land).length > 0)
        const isNeeded = poweredBy(state, plant, land).some((one) => !powered.includes(one))
        return able.length > 0 && isNeeded ? [{ plantId, asked: able }] : []
    })
}

export type PlantQuestion = { readonly plantId: string; readonly playerId: string }

// One plant is enough for a producer, so where several could feed the same one their owners are
// asked in the order of play.
export function plantsAskedNow(state: State, land: Land = state.land()): PlantQuestion[] {
    const open = state.firing.map(({ plantId, asked: [playerId] }) => ({
        plantId,
        playerId,
        producers: poweredBy(state, state.building(plantId), land)
    }))
    return open
        .filter(({ playerId, producers }) =>
            open.every(
                (other) =>
                    state.position(other.playerId) >= state.position(playerId) ||
                    !other.producers.some((producer) => producers.includes(producer))
            )
        )
        .map(({ plantId, playerId }) => ({ plantId, playerId }))
}

export function firePlant(state: State, plantId: string, { from, good }: Fuel) {
    pay(state, [{ from, goods: [{ good, count: 1 }] }])
    state.fired.push(plantId)
    state.firing = state.firing.filter((firing) => firing.plantId !== plantId)
}

export function leavePlant(state: State, plantId: string, playerId: string) {
    state.firing = state.firing
        .map((firing) =>
            firing.plantId === plantId
                ? { plantId, asked: firing.asked.filter((id) => id !== playerId) }
                : firing
        )
        .filter(({ asked }) => asked.length > 0)
}

export function openProduction(state: State): TurnReport {
    state.turn += 1
    resetForTurn(state)
    const land = state.land()
    const sawn = sawBeforeFiring(state, land)
    const { plants, burned } = firePlants(state, land)
    const powered = new Set(plants.flatMap((plant) => poweredBy(state, plant, land)))
    const output = produceAll(state, powered)
    const bred = breedGeese(state, land)
    const { made: unattended, wasted } = joinUnattended([
        ...sawn,
        ...deserted(state, land).map((tile) => runUnattended(state, tile, land))
    ])
    return { turn: state.turn, burned, output, bred, unattended, wasted }
}

function deserted(state: State, land: Land): TileId[] {
    return land.tiles.map(({ id }) => id).filter((tile) => state.transportersOn(tile).length === 0)
}

// The sawmill of a city comes before its power plant (&Cetera, City).
function sawBeforeFiring(state: State, land: Land): Unattended[] {
    const plantTiles = plantsOf(state).map(({ place }) => tileOf(place))
    return deserted(state, land)
        .filter((tile) => plantTiles.includes(tile))
        .flatMap((tile) => state.buildingsOn(tile))
        .filter(({ type }) => type === BuildingType.Sawmill)
        .map((sawmill) => runFactory(state, sawmill, land))
}

function resetForTurn(state: State) {
    for (const building of state.buildings) building.batchesMade = 0
    settleGoods(state)
    for (const transporter of state.transporters) delete transporter.trip
    for (const player of state.players) player.startTurn(Phase.Production)
    state.idleManagers = []
    state.bred = []
    state.managed = state.tiles
        .map(({ id }) => id)
        .filter((tile) => countIn(state.goodsOn(tile), Good.Manager) > 0)
}

// What has moved is remembered for the whole turn: others exchange and pay fares by it.
function settleGoods(state: State) {
    for (const [place, stacks] of Object.entries(state.ground)) state.ground[place] = plain(stacks)
    for (const transporter of state.transporters) transporter.cargo = plain(transporter.cargo)
}

function firePlants(state: State, land: Land): { plants: Building[] } & Pick<TurnReport, 'burned'> {
    const burned: TurnReport['burned'] = []
    const plants = plantsOf(state).filter((plant) => {
        if (state.fired.includes(plant.id)) return true
        const fuel = burnsByItself(state, plant, land)
        if (!fuel) return false
        pay(state, [fuel])
        for (const { good } of fuel.goods) burned.push({ place: plant.place, good })
        return true
    })
    state.fired = []
    state.firing = []
    return { plants, burned }
}

function produceAll(state: State, powered: ReadonlySet<Building>): Made[] {
    return state.buildings.flatMap((building) => {
        const goods: Goods = primaryOutput(state, building, powered.has(building), () =>
            state.getProtectedPrng()
        )
        if (goods.length === 0) return []
        state.drop(building.place, goods)
        return [{ buildingId: building.id, type: building.type, place: building.place, goods }]
    })
}

function breedGeese(state: State, land: Land): TileId[] {
    const tiles = land.tiles.map(({ id }) => id).filter((tile) => hasGeesePair(state, land, tile))
    for (const tile of tiles) {
        const place = land.banks(tile).find((bank) => state.goodsAt(bank).length > 0)
        if (place !== undefined) state.drop(place, [{ good: Good.Goose, count: 1 }])
    }
    return tiles
}

function tilesOf(state: State, playerId: string): TileId[] {
    return [...new Set(state.transportersOf(playerId).map(({ place }) => tileOf(place)))]
}

export function leaveProduction(state: State, playerId: string): Unattended {
    return joinUnattended(
        tilesOf(state, playerId)
            .filter((tile) => producersOn(state, playerId, [tile]).length === 0)
            .map((tile) => runUnattended(state, tile))
    )
}

// Where others are the last to leave. That is not so where the player still produces too.
function leftToOthers(
    state: State,
    { playerId, phase }: HydratedRoadsAndBoatsPlayerState
): TileId[] {
    const own = phase === Phase.Production ? tilesOf(state, playerId) : []
    const others = state.players.filter(
        (other) => other.playerId !== playerId && other.phase === Phase.Production
    )
    return [...new Set(others.flatMap((other) => tilesOf(state, other.playerId)))].filter(
        (tile) => !own.includes(tile)
    )
}

export function finishForOthers(state: State, player: HydratedRoadsAndBoatsPlayerState) {
    const land = state.land()
    for (const tile of leftToOthers(state, player)) runUnattended(state, tile, land)
}

// The same only where the player stands too. Says whether that has changed anything.
export function finishBeside(state: State, player: HydratedRoadsAndBoatsPlayerState): boolean {
    const own = tilesOf(state, player.playerId)
    const { made, wasted } = joinUnattended(
        leftToOthers(state, player)
            .filter((tile) => own.includes(tile))
            .map((tile) => runUnattended(state, tile))
    )
    return made.length + wasted.length > 0
}

export function isPlanning(state: State, player: HydratedRoadsAndBoatsPlayerState): boolean {
    return state.planner === player.playerId || player.plansAhead === PlanStanding.Waits
}

export function leavePhase(state: State, player: HydratedRoadsAndBoatsPlayerState): Unattended {
    const { phase, playerId } = player
    const left =
        phase === Phase.Production ? leaveProduction(state, playerId) : { made: [], wasted: [] }
    if (phase === Phase.Production) {
        for (const transporter of state.transportersOf(playerId)) delete transporter.leftBehind
    }
    state.exchanges = state.exchanges.filter(({ fromId }) => fromId !== playerId)
    const waits = player.plansAhead === PlanStanding.Waits
    // With their turn back in production a player can still ask for a new order of the movement.
    const keepsOrder = player.letsOrderStand || isPlanning(state, player)
    player.startPhase(phaseAfter(phase))
    if (keepsOrder && player.phase !== Phase.Wonder) player.keepOrder()
    // With a new order on its way there is nothing to ask a planner at the wonder.
    if (waits && isPaused(state, playerId)) player.plansAhead = PlanStanding.Waits
    return left
}
