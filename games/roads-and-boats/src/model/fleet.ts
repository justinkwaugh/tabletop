import { BuildingType } from '../components/buildings.js'
import {
    LAND_FACTORIES,
    TRANSPORTER_FACTORIES,
    TRANSPORTER_RECIPES,
    WATER_FACTORIES,
    type TransporterRecipe
} from '../components/recipes.js'
import { Subject } from '../components/research.js'
import { TRANSPORTER_LIMIT, TransporterKind, isBoat, mediumOf } from '../components/transporters.js'
import { crewAt, reachablePlaces } from './access.js'
import type { Building, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { launchSites, unloadSites } from './movement.js'
import { meetsIngredients, paidGoods, pay, paymentProblem, type Payment } from './payment.js'
import { donkeyPair, batchesLeft } from './production.js'
import type { TileId } from './tiles.js'
import {
    distinctPositions,
    limitOf,
    positionOf,
    putAt,
    samePosition,
    type Position,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type FleetOrder = {
    readonly playerId: string
    readonly buildingId: string
    readonly payment: Payment
    readonly donkeyId?: string
    readonly at?: Position
    readonly scrapped?: true
    readonly nth?: number
} & Farewell

export type Farewell = { readonly retireId?: string; readonly leaveAt?: Position }

export function fleetRecipe(building: Building): TransporterRecipe | undefined {
    return TRANSPORTER_RECIPES[building.type]
}

export function mustUnload(kind: TransporterKind, donkey: Transporter): boolean {
    return kind === TransporterKind.Caravan && donkey.cargo.length > 0
}

export function retirable(state: State, playerId: string): Transporter[] {
    return state
        .transportersOf(playerId)
        .filter(({ place }) =>
            state
                .buildingsOn(tileOf(place))
                .some(({ type }) => TRANSPORTER_FACTORIES.includes(type))
        )
}

export function leavingSites(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Position[] {
    const passenger = state.passengerOf(transporter.id)
    if (passenger) {
        const sites = distinctPositions(unloadSites(state, transporter, passenger, land))
        return sites.length > 0 ? sites : [positionOf(transporter)]
    }
    if (transporter.cargo.length === 0) return []
    return reachablePlaces(state, transporter.place, land)
        .filter((place) => !land.isRiver(place))
        .map((place) => ({ place }))
}

function farewellProblem(
    state: State,
    playerId: string,
    { retireId, leaveAt }: Farewell,
    land: Land
): string | undefined {
    if (retireId === undefined) return undefined
    const retired = retirable(state, playerId).find(({ id }) => id === retireId)
    if (retired === undefined) return 'That one cannot be given up here'
    const sites = leavingSites(state, retired, land)
    if (leaveAt === undefined) {
        return sites.length > 1 ? 'Choose where its load is left' : undefined
    }
    return sites.some((site) => samePosition(site, leaveAt))
        ? undefined
        : 'Its load cannot be left there'
}

export function limitProblem(
    state: State,
    playerId: string,
    kind: TransporterKind,
    givenUp: readonly string[] = []
): string | undefined {
    const fleet = state.transportersOf(playerId).filter(({ id }) => !givenUp.includes(id))
    if (fleet.length >= TRANSPORTER_LIMIT) return 'You can have eight transporters at most'
    const same = fleet.filter((other) => mediumOf(other.kind) === mediumOf(kind)).length
    return same >= limitOf(kind) ? 'You have as many of those as you can' : undefined
}

export function makeProblem(
    state: State,
    order: FleetOrder,
    land: Land = state.land()
): string | undefined {
    const building = state.building(order.buildingId)
    const recipe = fleetRecipe(building)
    if (recipe === undefined) return 'That building makes no transporters'
    if (batchesLeft(state, building) < 1) return 'The factory can make no more this turn'
    const { playerId, nth } = order
    if (nth !== undefined && isTaken(state, nameOfNext(state, playerId, building.id, nth))) {
        return 'That one has been made already'
    }
    const crew = crewAt(state, order.playerId, building.place, land)
    if (crew.length === 0) return 'You have no transporter there'
    if (recipe.fromDonkey) {
        const donkey = crew.find(({ id }) => id === order.donkeyId)
        if (donkey?.kind !== TransporterKind.Donkey) return 'It takes one of your donkeys'
        if (mustUnload(recipe.makes, donkey)) return 'The donkey must be unloaded first'
    }
    const problem = paymentProblem(state, order.playerId, building.place, order.payment, land)
    if (problem) return problem
    if (!meetsIngredients(paidGoods(order.payment), recipe.inputs)) {
        return 'Those are not the goods it needs'
    }
    const site = startOf(state, building, recipe.makes, order, land)
    if (site === undefined) return 'There is no water to launch it in'
    if (order.retireId !== undefined && order.retireId === order.donkeyId) {
        return 'That one cannot be given up here'
    }
    const farewell = farewellProblem(state, order.playerId, order, land)
    if (farewell) return farewell
    const limit = limitProblem(state, order.playerId, recipe.makes, givenUpBy(order))
    if (order.scrapped) return limit === undefined ? 'There is room for the new one' : undefined
    return limit
}

function givenUpBy({ donkeyId, retireId }: FleetOrder): string[] {
    return [donkeyId, retireId].flatMap((id) => id ?? [])
}

function startOf(
    state: State,
    building: Building,
    kind: TransporterKind,
    { at, playerId }: Pick<FleetOrder, 'at' | 'playerId'>,
    land: Land
): Position | undefined {
    if (!isBoat(kind)) return at === undefined ? { place: building.place } : undefined
    return launchSites(state, building.place, playerId, land).find(
        (site) => at !== undefined && samePosition(site, at)
    )
}

export function retire(state: State, { retireId, leaveAt }: Farewell) {
    if (retireId === undefined) return
    const retired = state.transporter(retireId)
    const passenger = state.passengerOf(retireId)
    const site = leaveAt ?? leavingSites(state, retired)[0]
    if (passenger) {
        delete passenger.aboard
        putAt(passenger, site)
        // As if it had been unloaded then (designer, forum threads 1375330 and 3733235).
        passenger.leftBehind = true
    }
    state.transporters = state.transporters.filter(({ id }) => id !== retireId)
    if (retired.cargo.length > 0) state.drop(site.place, retired.cargo)
}

export function make(state: State, order: FleetOrder): Transporter {
    const building = state.building(order.buildingId)
    const recipe = fleetRecipe(building)
    if (recipe === undefined) throw Error('That building makes no transporters')
    const site = startOf(state, building, recipe.makes, order, state.land())
    if (site === undefined) throw Error('There is no water to launch it in')
    pay(state, order.payment)
    building.batchesMade += 1
    retire(state, order)
    const cargo = order.donkeyId ? state.transporter(order.donkeyId).cargo : []
    if (order.donkeyId !== undefined) {
        state.transporters = state.transporters.filter(({ id }) => id !== order.donkeyId)
    }
    const id = nameOfNext(state, order.playerId, building.id, order.nth)
    const made = addTransporter(state, order.playerId, recipe.makes, site, id)
    made.cargo = cargo
    // Whoever has too many may put the newest out of use (rulebook, Limited number of transporters).
    if (order.scrapped) retire(state, { retireId: made.id })
    return made
}

// By factory or pasture and turn, so that a plan knows it by the same name whatever becomes of the
// others it makes.
export function nameOfNext(
    state: State,
    playerId: string,
    from: string,
    nth = nthOfNext(state, playerId, from)
): string {
    const name = `${playerId}:${state.turn}:${from}`
    return nth === 1 ? name : `${name}:${nth}`
}

function nthOfNext(state: State, playerId: string, from: string): number {
    let nth = 1
    while (isTaken(state, nameOfNext(state, playerId, from, nth))) nth += 1
    return nth
}

// What an order for the next one says of it, which is nothing for the first of the turn.
export function countedAs(state: State, playerId: string, from: string): Pick<FleetOrder, 'nth'> {
    const nth = nthOfNext(state, playerId, from)
    return nth > 1 ? { nth } : {}
}

function isTaken(state: State, transporterId: string): boolean {
    return state.transporters.some(({ id }) => id === transporterId)
}

export function addTransporter(
    state: State,
    playerId: string,
    kind: TransporterKind,
    { place, dock }: Position,
    id = nextNumber(state, playerId)
): Transporter {
    const transporter: Transporter = {
        id,
        playerId,
        kind,
        place,
        ...(dock === undefined ? {} : { dock }),
        cargo: []
    }
    state.transporters.push(transporter)
    return transporter
}

function nextNumber(state: State, playerId: string): string {
    const player = state.getPlayerState(playerId)
    player.transportersMade += 1
    return `${playerId}:${player.transportersMade}`
}

export function breedProblem(
    state: State,
    playerId: string,
    tile: TileId,
    farewell: Farewell = {},
    land: Land = state.land()
): string | undefined {
    if (state.bred.includes(tile)) return 'They have bred this turn'
    if (!donkeyPair(state, land, tile, playerId)) return 'Two donkeys must be alone on a pasture'
    const problem = farewellProblem(state, playerId, farewell, land)
    if (problem) return problem
    const { retireId } = farewell
    return limitProblem(
        state,
        playerId,
        TransporterKind.Donkey,
        retireId === undefined ? [] : [retireId]
    )
}

export const FACTORY_SUBJECTS: Partial<Record<Subject, BuildingType>> = {
    [Subject.Trucks]: BuildingType.TruckFactory,
    [Subject.Rowboats]: BuildingType.RowboatFactory,
    [Subject.Steamers]: BuildingType.SteamerFactory
}

export function upgradesOf(
    state: State,
    playerId: string,
    land: Land = state.land()
): { building: Building; to: BuildingType }[] {
    const subjects = state.getPlayerState(playerId).freshResearch
    return subjects.flatMap((subject) => {
        const to = FACTORY_SUBJECTS[subject]
        if (to === undefined) return []
        const family = LAND_FACTORIES.includes(to) ? LAND_FACTORIES : WATER_FACTORIES
        return state.buildings
            .filter(
                ({ type, place }) =>
                    type !== to &&
                    family.includes(type) &&
                    crewAt(state, playerId, place, land).length > 0
            )
            .map((building) => ({ building, to }))
    })
}
