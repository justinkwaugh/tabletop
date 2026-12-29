import { BuildingType, type SchoolSite } from '../components/buildings.js'
import { Good, countIn, mergeGoods, totalIn } from '../components/goods.js'
import { LAND_FACTORIES, TRANSPORTER_RECIPES, WATER_FACTORIES } from '../components/recipes.js'
import { TransporterKind, isBoat } from '../components/transporters.js'
import { buildersAt } from './access.js'
import { unloadOptions } from './carrying.js'
import {
    WorkKind,
    buildingRoom,
    openSchoolSites,
    tilesOfWork,
    worksFrom,
    type Work
} from './construction.js'
import type { Building, HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import { managersToAnnounce } from './managers.js'
import { launchSites, waysOf } from './movement.js'
import { isPlaceHolder, suggestPayment, type Payment } from './payment.js'
import { PHASES, Phase, canPlanIn, phaseRank } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { batchesLeft } from './production.js'
import { trainStops } from './rails.js'
import { plain } from './stacks.js'
import { acrossSide, type TileId } from './tiles.js'
import type { Transfer } from './transfer.js'
import {
    distinctPositions,
    isAloft,
    positionOf,
    samePosition,
    type Position,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

function tilesReached(
    state: State,
    land: Land,
    { phase }: Player,
    transporter: Transporter
): TileId[] {
    const { kind, trip, place } = transporter
    if (isAloft(transporter) || (kind === TransporterKind.Plane && trip === undefined)) {
        return land.tiles.map(({ id }) => id)
    }
    const mayRide = phase === Phase.Production || couldPayFare(state, tileOf(place))
    return [
        tileOf(place),
        ...waysOf(state, transporter, land).map(({ at }) => tileOf(at.place)),
        ...(mayRide ? trainStops(state, transporter, land) : []).map((stop) => tileOf(stop.place))
    ]
}

// What pays for a train lies there since before the movement phase, so none can still be brought.
function couldPayFare(state: State, tile: TileId): boolean {
    const cargo = state.transportersOn(tile).flatMap((transporter) => transporter.cargo)
    const ground = Object.entries(state.ground).flatMap(([place, stacks]) =>
        tileOf(place) === tile ? stacks : []
    )
    return [...cargo, ...ground].some(({ movedBy }) => movedBy === undefined)
}

function startsOf(
    state: State,
    land: Land,
    { phase }: Player,
    transporter: Transporter
): Position[] {
    const { id, playerId, kind, place, aboard } = transporter
    const isStuck = aboard !== undefined && phase !== Phase.Production
    const starts = [
        ...(isStuck ? [] : [positionOf(transporter)]),
        ...unloadOptions(state, transporter, land)
    ]
    const tile = tileOf(place)
    const company =
        state.transportersOn(tile).some((own) => own.playerId === playerId && own.id !== id) ||
        state.buildingsOn(tile).some(({ type }) => BEST_MADE[type] !== undefined)
    if (phase !== Phase.Production || !company) return starts
    const banks = land.banks(tile)
    const ashore = isBoat(kind)
        ? banks.flatMap((bank) => launchSites(state, bank, playerId, land))
        : banks.map((bank) => ({ place: bank }))
    return distinctPositions([...starts, ...ashore])
}

function tilesReachedByFleet(state: State, land: Land, player: Player): TileId[] {
    return state.transportersOf(player.playerId).flatMap((transporter) => {
        const { dock: _dock, aboard: _aboard, ...free } = transporter
        return startsOf(state, land, player, transporter).flatMap((start) =>
            tilesReached(state, land, player, { ...free, ...start })
        )
    })
}

const BEST_MADE: Partial<Record<BuildingType, TransporterKind>> = {
    ...Object.fromEntries(LAND_FACTORIES.map((type) => [type, TransporterKind.Truck])),
    ...Object.fromEntries(WATER_FACTORIES.map((type) => [type, TransporterKind.Steamer])),
    [BuildingType.Airport]: TransporterKind.Plane,
    [BuildingType.Atelier]: TransporterKind.Caravan
}

// Nothing is brought to a tile while its owner still produces there.
function couldStillMake(state: State, building: Building): boolean {
    const { type, place } = building
    const recipe = TRANSPORTER_RECIPES[type]
    if (recipe === undefined) return false
    const tile = tileOf(place)
    if (state.buildingsOn(tile).length > 1) return true
    const cargo = state.transportersOn(tile).map((transporter) => plain(transporter.cargo))
    const goods = mergeGoods(state.goodsOn(tile), ...cargo)
    // Research can turn one factory into another, which starts afresh.
    if ([...LAND_FACTORIES, ...WATER_FACTORIES].includes(type)) return totalIn(goods) > 0
    const hasCapacity = batchesLeft(state, building) > 0 || countIn(goods, Good.Manager) > 0
    return hasCapacity && suggestPayment([{ from: place, goods }], recipe.inputs) !== undefined
}

function tilesReachedByNew(state: State, land: Land, player: Player): TileId[] {
    const tiles = new Set(state.transportersOf(player.playerId).map(({ place }) => tileOf(place)))
    return state.buildings
        .filter((building) => tiles.has(tileOf(building.place)) && couldStillMake(state, building))
        .flatMap(({ type, place }) => {
            const kind = BEST_MADE[type]
            if (kind === undefined) return []
            const starts: Position[] = isBoat(kind)
                ? land
                      .banks(tileOf(place))
                      .flatMap((bank) => launchSites(state, bank, player.playerId, land))
                : [{ place }]
            const { playerId } = player
            return distinctPositions(starts).flatMap((start) =>
                tilesReached(state, land, player, {
                    id: 'new',
                    playerId,
                    kind,
                    cargo: [],
                    ...start
                })
            )
        })
}

// The tiles a player may still touch in a phase. Never too few: others may only play ahead of them
// elsewhere.
export function claimOf(state: State, land: Land, player: Player, phase: Phase): Set<TileId> {
    if (phase === Phase.Production || phaseRank(player.phase) > phaseRank(Phase.Movement)) {
        return new Set(state.transportersOf(player.playerId).map(({ place }) => tileOf(place)))
    }
    const made = player.phase === Phase.Production ? tilesReachedByNew(state, land, player) : []
    return new Set([...tilesReachedByFleet(state, land, player), ...made])
}

// Who still comes before a player on a tile, and who could ask for an order in which others do.
export type Holders = { readonly ahead: readonly string[]; readonly undecided: readonly string[] }

export type Claims = ReadonlyMap<TileId, Holders>

// Who can still ask for a new order that counts in a phase.
export function undecidedOn(state: State, phase: Phase): string[] {
    if (!state.playsTogether) return []
    const rank = phaseRank(phase)
    return state.players
        .filter((player) => {
            const at = phaseRank(player.phase)
            // Whoever plans is still asked about the order of the wonder once they come to it.
            const isDecided =
                player.plansAhead !== undefined && canPlanIn(phase) && phase !== Phase.Wonder
            return !isDecided && (at < rank || (at === rank && !player.acceptsOrder))
        })
        .map(({ playerId }) => playerId)
}

// At one screen everybody waits their turn, and a planner plays as if everybody else were done.
function isUnopposed(state: State, playerId: string): boolean {
    return !state.playsTogether || state.planner === playerId
}

export function claimsAgainst(state: State, playerId: string, land: Land = state.land()): Claims {
    const player = state.getPlayerState(playerId)
    const claims = new Map<TileId, Holders>()
    const hold = (tile: TileId, holders: Partial<Holders>) => {
        claims.set(tile, joinedHolders([claims.get(tile) ?? NOBODY, { ...NOBODY, ...holders }]))
    }
    // A new order could still put anybody first who plays the same phase, whoever asks for it.
    const undecided = undecidedOn(state, player.phase).filter((id) => id !== playerId)
    for (const other of state.players) {
        if (other.playerId === playerId || phaseRank(other.phase) > phaseRank(player.phase))
            continue
        const isAhead = comesBefore(state, other, player)
        if (!isAhead && undecided.length === 0) continue
        const holders = isAhead ? { ahead: [other.playerId] } : { undecided }
        for (const tile of tilesUpTo(state, land, other, player.phase)) hold(tile, holders)
    }
    if (player.phase === Phase.Production) {
        for (const { tile, playerId: owner } of managersToAnnounce(state)) {
            if (owner !== playerId) hold(tile, { ahead: [owner] })
        }
    }
    return claims
}

const NOBODY: Holders = { ahead: [], undecided: [] }

export function joinedHolders(many: readonly Holders[]): Holders {
    const ahead = [...new Set(many.flatMap((holders) => holders.ahead))]
    const undecided = new Set(many.flatMap((holders) => holders.undecided))
    return { ahead, undecided: [...undecided].filter((id) => !ahead.includes(id)) }
}

function comesBefore(state: State, other: Player, player: Player): boolean {
    return (
        phaseRank(other.phase) < phaseRank(player.phase) ||
        state.position(other.playerId) < state.position(player.playerId)
    )
}

function tilesUpTo(state: State, land: Land, player: Player, last: Phase): Set<TileId> {
    const phases = PHASES.slice(phaseRank(player.phase), phaseRank(last) + 1)
    return new Set(phases.flatMap((phase) => [...claimOf(state, land, player, phase)]))
}

export function holdersOf(claims: Claims, tiles: Iterable<TileId>): Holders {
    return joinedHolders([...tiles].flatMap((tile) => claims.get(tile) ?? []))
}

function waitingFor(claims: Claims, tiles: Iterable<TileId>): string[] {
    const { ahead, undecided } = holdersOf(claims, tiles)
    return [...ahead, ...undecided]
}

// What stops an Action only for as long as somebody else could still come first.
export class HeldUpError extends Error {
    override readonly name = 'HeldUpError'

    constructor(
        readonly playerIds: readonly string[],
        message: string
    ) {
        super(message)
    }
}

export function blockers(
    state: State,
    playerId: string,
    tiles: Iterable<TileId>,
    land: Land = state.land()
): string[] {
    if (isUnopposed(state, playerId)) return []
    return waitingFor(claimsAgainst(state, playerId, land), tiles)
}

// The seas from which somebody ahead could still wall off the coast, which puts a docked boat back
// to sea before it builds or pays (rulebook, Walls).
export function mooringsFor(
    state: State,
    playerId: string,
    place: PlaceId,
    payment: Payment,
    land: Land = state.land()
): TileId[] {
    const builders = buildersAt(state, playerId, place, land)
    const isAnyAshore = builders.some(({ dock }) => dock === undefined)
    return builders.flatMap(({ id, place: at, dock }) => {
        const isNeeded = !isAnyAshore || payment.some(({ from }) => from === id)
        return dock !== undefined && isNeeded ? [acrossSide(tileOf(at), dock)] : []
    })
}

export function groundOfWork(
    state: State,
    playerId: string,
    work: Work,
    land: Land = state.land()
): TileId[] {
    const { place, payment } = work
    return [
        ...tilesOfWork(work),
        ...groundOfSchools(state, land, schoolsChosen(state, work, land)),
        ...mooringsFor(state, playerId, place, payment, land)
    ]
}

function schoolsToChoose(state: State, work: Work, land: Land): SchoolSite[] {
    if (work.kind !== WorkKind.Building || work.building !== BuildingType.BusinessSchool) return []
    return work.school ? [work.school] : openSchoolSites(state, land, tileOf(work.place))
}

function schoolsChosen(state: State, work: Work, land: Land): SchoolSite[] {
    const schools = schoolsToChoose(state, work, land)
    return schools.length === 1 ? schools : []
}

// There is only one business school of each kind, so somebody ahead could build it elsewhere.
function groundOfSchools(state: State, land: Land, schools: readonly SchoolSite[]): TileId[] {
    if (schools.length === 0) return []
    return land.tiles
        .map(({ id }) => id)
        .filter(
            (tile) =>
                state.buildingsOn(tile).length < buildingRoom(land, tile) &&
                openSchoolSites(state, land, tile).some((site) => schools.includes(site))
        )
}

// Goods and transporters that change hands beside a docked boat: until the building phase of
// everybody ahead is over, a wall can still put the boat back to sea (rulebook, Walls).
export function groundOfBerths(
    state: State,
    involved: readonly Transporter[],
    usesGround: boolean
): TileId[] {
    if (!usesGround && involved.every((one) => samePosition(one, involved[0]))) return []
    return involved.flatMap(({ playerId, place, dock }) =>
        dock === undefined || state.getPlayerState(playerId).phase !== Phase.Building
            ? []
            : [tileOf(place), acrossSide(tileOf(place), dock)]
    )
}

export function groundOfTransfer(
    state: State,
    { transporterId, from, to }: Pick<Transfer, 'transporterId' | 'from' | 'to'>
): TileId[] {
    const holders = [from, to].filter((holder) => !isPlaceHolder(holder))
    const involved = [...new Set([transporterId, ...holders])].map((id) => state.transporter(id))
    const usesGround = holders.length < 2
    const ground = usesGround ? [tileOf(state.transporter(transporterId).place)] : []
    return [...ground, ...groundOfBerths(state, involved, usesGround)]
}

export function producersOn(state: State, playerId: string, tiles: readonly TileId[]): string[] {
    if (state.planner === playerId) return []
    return state.players
        .filter(
            (other) =>
                other.playerId !== playerId &&
                other.phase === Phase.Production &&
                state
                    .transportersOf(other.playerId)
                    .some(({ place }) => tiles.includes(tileOf(place)))
        )
        .map(({ playerId: id }) => id)
}

// A line needs the tile across it too, and a docked boat that builds or pays the sea beside it.
function groundOfBuilding(state: State, land: Land, playerId: string): TileId[] {
    return state.transportersOf(playerId).flatMap((transporter) => {
        const works = worksFrom(state, transporter, land)
        const { place, dock } = transporter
        const sea = works.length > 0 && dock !== undefined ? [acrossSide(tileOf(place), dock)] : []
        const ground = works.flatMap((work) => [
            ...tilesOfWork(work),
            ...groundOfSchools(state, land, schoolsToChoose(state, work, land))
        ])
        return [...ground, ...sea]
    })
}

export type Holdup = { readonly playerIds: string[]; readonly tiles: TileId[] }

// Whom a player is held up by anywhere this phase, and on which tiles.
export function holdupOf(state: State, playerId: string, land: Land = state.land()): Holdup {
    if (isUnopposed(state, playerId)) return { playerIds: [], tiles: [] }
    const player = state.getPlayerState(playerId)
    const ground = claimOf(state, land, player, player.phase)
    if (player.phase === Phase.Building) {
        for (const tile of groundOfBuilding(state, land, playerId)) ground.add(tile)
    }
    const claims = claimsAgainst(state, playerId, land)
    return {
        playerIds: waitingFor(claims, ground),
        tiles: [...ground].filter((tile) => claims.has(tile))
    }
}

export function rivals(state: State, playerId: string, land: Land = state.land()): string[] {
    return holdupOf(state, playerId, land).playerIds
}
