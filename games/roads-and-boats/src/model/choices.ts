import { BuildingType } from '../components/buildings.js'
import { WOOD, isArtwork, type Goods } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { TRANSPORTER_RECIPES } from '../components/recipes.js'
import { LATER_RESEARCH_COST, RESEARCH_COST, SUBJECTS, Subject } from '../components/research.js'
import { WEALTH } from '../components/setup.js'
import { TransporterKind, isBoat } from '../components/transporters.js'
import { crewAt, hasFactory, isHandsFree, reachablePlaces } from './access.js'
import { boardProblem } from './carrying.js'
import { claimOf } from './conflicts.js'
import { worksFrom } from './construction.js'
import { partnersOf } from './exchange.js'
import { breedProblem, limitProblem, retirable, upgradesOf } from './fleet.js'
import type { Building, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import { managerProblem } from './managers.js'
import { launchSites } from './movement.js'
import { isPaused } from './order.js'
import { asIngredients, sourcesAt, suggestPayment, type Payment } from './payment.js'
import { Phase } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { batchesLeft, donkeyPair, offersAt, runsUnattended, type Offer } from './production.js'
import type { Stack } from './stacks.js'
import type { TileId } from './tiles.js'
import { isCaravan, roomOn, type Position, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

function tilesWithCrew(state: State, playerId: string): TileId[] {
    return [...new Set(state.transportersOf(playerId).map(({ place }) => tileOf(place)))]
}

function buildingsInUse(state: State, playerId: string, land: Land): Building[] {
    return tilesWithCrew(state, playerId)
        .flatMap((tile) => state.buildingsOn(tile))
        .filter(({ place }) => crewAt(state, playerId, place, land).length > 0)
}

export type FleetOffer = {
    readonly building: Building
    readonly kind: TransporterKind
    readonly payment: Payment
    readonly donkeys?: readonly Transporter[]
    readonly sites?: readonly Position[]
    // At the limit: the ones that can make room. The new one can always be given up instead.
    readonly toRetire?: readonly Transporter[]
}

export function fleetOffers(
    state: State,
    playerId: string,
    building: Building,
    land: Land = state.land()
): FleetOffer[] {
    const recipe = TRANSPORTER_RECIPES[building.type]
    if (recipe === undefined || batchesLeft(state, building) < 1) return []
    const { makes: kind, inputs, fromDonkey } = recipe
    const crew = crewAt(state, playerId, building.place, land)
    const payment = suggestPayment(sourcesAt(state, playerId, building.place, land), inputs)
    if (crew.length === 0 || payment === undefined) return []
    const donkeys = crew.filter((transporter) => transporter.kind === TransporterKind.Donkey)
    if (fromDonkey && donkeys.length === 0) return []
    const sites = isBoat(kind) ? launchSites(state, building.place, playerId, land) : undefined
    if (sites?.length === 0) return []
    const givenUp = fromDonkey ? [donkeys[0].id] : []
    const toRetire = roomFor(state, playerId, kind, givenUp)
    return [
        {
            building,
            kind,
            payment,
            ...(fromDonkey ? { donkeys } : {}),
            ...(sites ? { sites } : {}),
            ...(toRetire ? { toRetire } : {})
        }
    ]
}

export function roomFor(
    state: State,
    playerId: string,
    kind: TransporterKind,
    givenUp: readonly string[]
): Transporter[] | undefined {
    if (limitProblem(state, playerId, kind, givenUp) === undefined) return undefined
    return retirable(state, playerId).filter(
        ({ id }) =>
            !givenUp.includes(id) &&
            limitProblem(state, playerId, kind, [...givenUp, id]) === undefined
    )
}

export function researchCost(state: State, playerId: string): Goods {
    return state.getPlayerState(playerId).knows(Subject.Fundamental)
        ? LATER_RESEARCH_COST
        : RESEARCH_COST
}

export function openSubjects(state: State, playerId: string): Subject[] {
    const player = state.getPlayerState(playerId)
    return SUBJECTS.filter(
        (subject) =>
            !player.knows(subject) &&
            (subject !== Subject.Fundamental || state.plays(Module.FundamentalResearch))
    )
}

export type ResearchOffer = { readonly place: PlaceId; readonly payment: Payment }

export function researchOffers(
    state: State,
    playerId: string,
    land: Land = state.land()
): ResearchOffer[] {
    if (openSubjects(state, playerId).length === 0) return []
    const cost = asIngredients(researchCost(state, playerId))
    return tilesWithCrew(state, playerId).flatMap((tile) => {
        for (const place of land.banks(tile)) {
            const payment = suggestPayment(sourcesAt(state, playerId, place, land), cost)
            if (payment) return [{ place, payment }]
        }
        return []
    })
}

export type BreedingOffer = {
    readonly tile: TileId
    readonly toRetire?: readonly Transporter[]
}

export function breedingOffers(
    state: State,
    playerId: string,
    land: Land = state.land()
): BreedingOffer[] {
    const toRetire = roomFor(state, playerId, TransporterKind.Donkey, [])
    if (toRetire?.length === 0) return []
    return tilesWithCrew(state, playerId)
        .filter(
            (tile) =>
                !state.bred.includes(tile) &&
                donkeyPair(state, land, tile, playerId) &&
                (toRetire !== undefined ||
                    breedProblem(state, playerId, tile, {}, land) === undefined)
        )
        .map((tile) => ({ tile, ...(toRetire ? { toRetire } : {}) }))
}

export type ProductionChoices = {
    readonly goods: readonly Offer[]
    readonly fleet: readonly FleetOffer[]
    readonly research: readonly ResearchOffer[]
    readonly upgrades: readonly { building: Building; to: BuildingType }[]
    readonly breeding: readonly BreedingOffer[]
    readonly managers: readonly TileId[]
}

export function productionChoices(
    state: State,
    playerId: string,
    land: Land = state.land()
): ProductionChoices {
    const buildings = buildingsInUse(state, playerId, land)
    return {
        goods: buildings.flatMap((building) => offersAt(state, playerId, building, land)),
        fleet: buildings.flatMap((building) => fleetOffers(state, playerId, building, land)),
        research: researchOffers(state, playerId, land),
        upgrades: upgradesOf(state, playerId, land),
        breeding: breedingOffers(state, playerId, land),
        managers: tilesWithCrew(state, playerId).filter(
            (tile) => managerProblem(state, playerId, tile) === undefined
        )
    }
}

function hasChoices(choices: ProductionChoices): boolean {
    const { goods, fleet, research, upgrades, breeding, managers } = choices
    return [goods, fleet, research, upgrades, breeding, managers].some((list) => list.length > 0)
}

type Present = { readonly state: State; readonly playerId: string; readonly land: Land }

function handlers({ state, playerId }: Present): Transporter[] {
    return state.transportersOf(playerId).filter((transporter) => isHandsFree(state, transporter))
}

function groundWithin({ state, land }: Present, transporter: Transporter): readonly Stack[] {
    return reachablePlaces(state, transporter.place, land).flatMap((place) => state.goodsAt(place))
}

function dealsWithOthers(present: Present): boolean {
    const { state, playerId, land } = present
    return handlers(present).some(
        (transporter) =>
            (groundWithin(present, transporter).length > 0 &&
                state
                    .transportersOn(tileOf(transporter.place))
                    .some((other) => other.playerId !== playerId)) ||
            partnersOf(state, transporter, land).some(
                ({ cargo }) => cargo.length + transporter.cargo.length > 0
            )
    )
}

function couldLoseGoods(present: Present): boolean {
    const { state, playerId, land } = present
    const exposed = handlers(present).filter(
        (transporter) =>
            roomOn(transporter) > 0 &&
            transporter.kind !== TransporterKind.Plane &&
            groundWithin(present, transporter).some(
                ({ good }) => !isCaravan(transporter) || isArtwork(good)
            )
    )
    if (exposed.length === 0) return false
    const comers = state.players
        .filter((other) => other.playerId !== playerId)
        .map((other) => claimOf(state, land, other, Phase.Movement))
    return exposed.some(({ place }) => comers.some((claim) => claim.has(tileOf(place))))
}

function couldFerry(present: Present): boolean {
    const { state, land } = present
    const fleet = handlers(present).map((transporter) => ({ ...transporter, cargo: [] }))
    return fleet.some((passenger) =>
        fleet.some(
            (carrier) =>
                (isBoat(passenger.kind) ? !isBoat(carrier.kind) : land.isRiver(carrier.place)) &&
                boardProblem(state, passenger, carrier, land) === undefined
        )
    )
}

export function hasProductionToDo(state: State, playerId: string): boolean {
    const present = { state, playerId, land: state.land() }
    return (
        hasChoices(productionChoices(state, playerId, present.land)) ||
        dealsWithOthers(present) ||
        couldLoseGoods(present) ||
        couldFerry(present) ||
        tilesWithCrew(state, playerId).some((tile) => leavesWork(present, tile))
    )
}

function leavesWork({ state, land }: Present, tile: TileId): boolean {
    if (state.goodsOn(tile).length === 0) return false
    return hasFactory(state, tile) || runsUnattended(state, tile, land)
}

function shouldLoad(present: Present): boolean {
    const { state } = present
    return handlers(present).some((transporter) => {
        if (roomOn(transporter) === 0) return false
        const plant = state
            .buildingsOn(tileOf(transporter.place))
            .some(({ type }) => type === BuildingType.PowerPlant)
        return groundWithin(present, transporter).some(
            ({ good }) =>
                WEALTH[good] !== undefined ||
                isArtwork(good) ||
                (plant && WOOD.some((wood) => wood === good))
        )
    })
}

export function hasBuildingToDo(state: State, playerId: string): boolean {
    const present = { state, playerId, land: state.land() }
    return (
        dealsWithOthers(present) ||
        shouldLoad(present) ||
        state
            .transportersOf(playerId)
            .some((transporter) => worksFrom(state, transporter, present.land).length > 0)
    )
}

export function hasNothingToDo(state: State, player: HydratedRoadsAndBoatsPlayerState): boolean {
    return !isPaused(state, player.playerId) && isPhaseIdle(state, player)
}

export function isPhaseIdle(
    state: State,
    { playerId, phase, begun }: HydratedRoadsAndBoatsPlayerState
): boolean {
    if (phase === Phase.Production) return !hasProductionToDo(state, playerId)
    if (phase === Phase.Movement) return state.transportersOf(playerId).length === 0
    return phase === Phase.Building && !begun && !hasBuildingToDo(state, playerId)
}
