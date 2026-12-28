import { BuildingType } from '../components/buildings.js'
import { LAND_FACTORIES, WATER_FACTORIES } from '../components/recipes.js'
import { TransporterKind, isBoat } from '../components/transporters.js'
import { buildersAt } from './access.js'
import { unloadOptions } from './carrying.js'
import { tilesOfWork, worksFrom, type Work } from './construction.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import { managersToAnnounce } from './managers.js'
import { launchSites, waysOf } from './movement.js'
import type { Payment } from './payment.js'
import { PHASES, Phase, phaseRank } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { trainStops } from './rails.js'
import { acrossSide, type TileId } from './tiles.js'
import {
    distinctPositions,
    isAloft,
    positionOf,
    type Position,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

function tilesReached(state: State, land: Land, transporter: Transporter): TileId[] {
    const { kind, trip } = transporter
    if (isAloft(transporter) || (kind === TransporterKind.Plane && trip === undefined)) {
        return land.tiles.map(({ id }) => id)
    }
    return [
        tileOf(transporter.place),
        ...waysOf(state, transporter, land).map(({ at }) => tileOf(at.place)),
        ...trainStops(state, transporter, land).map(({ place }) => tileOf(place))
    ]
}

function startsOf(
    state: State,
    land: Land,
    { phase }: Player,
    transporter: Transporter
): Position[] {
    const starts = [positionOf(transporter), ...unloadOptions(state, transporter, land)]
    const { id, playerId, kind, place } = transporter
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
            tilesReached(state, land, { ...free, ...start })
        )
    })
}

const BEST_MADE: Partial<Record<BuildingType, TransporterKind>> = {
    ...Object.fromEntries(LAND_FACTORIES.map((type) => [type, TransporterKind.Truck])),
    ...Object.fromEntries(WATER_FACTORIES.map((type) => [type, TransporterKind.Steamer])),
    [BuildingType.Airport]: TransporterKind.Plane,
    [BuildingType.Atelier]: TransporterKind.Caravan
}

function tilesReachedByNew(state: State, land: Land, player: Player): TileId[] {
    const tiles = new Set(state.transportersOf(player.playerId).map(({ place }) => tileOf(place)))
    return state.buildings
        .filter(({ place }) => tiles.has(tileOf(place)))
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
                tilesReached(state, land, { id: 'new', playerId, kind, cargo: [], ...start })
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

export type Claims = {
    readonly byTile: ReadonlyMap<TileId, readonly string[]>
}

export function claimsAgainst(state: State, playerId: string, land: Land = state.land()): Claims {
    const player = state.getPlayerState(playerId)
    const byTile = new Map<TileId, string[]>()
    for (const other of state.players) {
        if (other.playerId === playerId) continue
        for (const tile of tilesAhead(state, land, player, other)) {
            byTile.set(tile, [...(byTile.get(tile) ?? []), other.playerId])
        }
    }
    if (player.phase === Phase.Production) {
        for (const { tile, playerId: owner } of managersToAnnounce(state)) {
            const known = byTile.get(tile) ?? []
            if (owner === playerId || known.includes(owner)) continue
            byTile.set(tile, [...known, owner])
        }
    }
    return { byTile }
}

function tilesAhead(state: State, land: Land, player: Player, other: Player): Set<TileId> {
    const rank = phaseRank(player.phase)
    const phases = PHASES.filter((phase) => {
        const at = phaseRank(phase)
        if (at < phaseRank(other.phase) || at > rank) return false
        if (at < rank || other.phase !== player.phase) return true
        const first = state.position(other.playerId) < state.position(player.playerId)
        return first || !other.acceptsOrder
    })
    return new Set(phases.flatMap((phase) => [...claimOf(state, land, other, phase)]))
}

export function waitingFor(claims: Claims, tiles: Iterable<TileId>): string[] {
    return [...new Set([...tiles].flatMap((tile) => claims.byTile.get(tile) ?? []))]
}

export function blockers(
    state: State,
    playerId: string,
    tiles: Iterable<TileId>,
    land: Land = state.land()
): string[] {
    if (!state.playsTogether) return []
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
    return [...tilesOfWork(work), ...mooringsFor(state, playerId, place, payment, land)]
}

export function producersOn(state: State, playerId: string, tiles: readonly TileId[]): string[] {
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
        return [...works.flatMap(tilesOfWork), ...sea]
    })
}

export function rivals(state: State, playerId: string, land: Land = state.land()): string[] {
    const player = state.getPlayerState(playerId)
    const claim = claimOf(state, land, player, player.phase)
    if (player.phase === Phase.Building) {
        for (const tile of groundOfBuilding(state, land, playerId)) claim.add(tile)
    }
    return blockers(state, playerId, claim, land)
}
