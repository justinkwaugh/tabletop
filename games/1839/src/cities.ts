import {
    RailwayMapState,
    getCompany,
    hexReservationFulfilled,
    type FinancialState,
    type HexReservation,
    type MapStateData,
    type StationPosition,
    type StationState,
    type TileNode
} from '@tabletop/18xx'
import { isGovernmentStation } from './government.js'
import { BigCityIds1839, Homes1839, Map1839, NrsSecondHomes1839, OoIds1839 } from './map.js'
import { TileSet1839 } from './tiles.js'

type CityState = MapStateData & StationState & Pick<FinancialState, 'companies'>
type City = Extract<TileNode, { kind: 'city' }>

const NrsId = 'NRS'

export function mapState1839(state: MapStateData): RailwayMapState {
    return new RailwayMapState(Map1839, TileSet1839, state.tileInventory)
}

export function cityNodes(state: MapStateData, locationId: string): City[] {
    return mapState1839(state)
        .tile(locationId)
        .face.nodes.flatMap((node) => (node.kind === 'city' ? [node] : []))
}

/** Companies' stations on the hex; the government's leave their spaces open (§7.5). */
function companyStationsOn(state: StationState, locationId: string) {
    return state.stations.flatMap((station) =>
        station.status === 'placed' &&
        station.position.locationId === locationId &&
        !isGovernmentStation(station)
            ? [station]
            : []
    )
}

/**
 * The spaces of a city no company's station holds, empty ones before government stations, less
 * those another company's printed home holds there (NCS's Amsterdam city).
 */
function cityPositions(
    state: CityState,
    locationId: string,
    node: City,
    companyId?: string
): StationPosition[] {
    const held = state.stationReservations.filter(
        (reservation) =>
            reservation.locationId === locationId &&
            reservation.nodeId === node.id &&
            reservation.companyId !== companyId
    ).length
    const taken = companyStationsOn(state, locationId)
    const government = (slot: number) =>
        state.stations.some(
            (station) =>
                isGovernmentStation(station) &&
                station.status === 'placed' &&
                station.position.locationId === locationId &&
                station.position.nodeId === node.id &&
                station.position.slot === slot
        )
    return Array.from({ length: node.stationSlots }, (_, slot) => slot)
        .filter(
            (slot) =>
                !taken.some(({ position }) => position.nodeId === node.id && position.slot === slot)
        )
        .sort((a, b) => Number(government(a)) - Number(government(b)) || a - b)
        .slice(held)
        .map((slot) => ({ locationId, nodeId: node.id, slot }))
}

/**
 * Spaces on a hex a station of the company may take, whoever else's home is reserved on the hex,
 * but not a city another company's printed home holds; with no company, those of none.
 */
export function hexPositions(
    state: CityState,
    locationId: string,
    companyId?: string
): StationPosition[] {
    return cityNodes(state, locationId).flatMap((node) =>
        cityPositions(state, locationId, node, companyId)
    )
}

/** Other companies' homes still to come on the hex. */
function claims(state: CityState, locationId: string, companyId: string | undefined): number {
    return (state.hexReservations ?? []).filter(
        (reservation) =>
            reservation.locationId === locationId &&
            reservation.companyId !== companyId &&
            !hexReservationFulfilled(state, reservation)
    ).length
}

/** Whether the NRS has still to place its home in Arnhem or Venlo (Table 14.1). */
export function nrsHomePending(state: CityState): boolean {
    return (
        !getCompany(state, NrsId).closed &&
        (state.hexReservations ?? []).some(
            (reservation) =>
                reservation.companyId === NrsId && Homes1839[NrsId].includes(reservation.locationId)
        )
    )
}

function unclaimedSpaces(
    state: CityState,
    locationId: string,
    companyId: string | undefined
): number {
    return hexPositions(state, locationId, companyId).length - claims(state, locationId, companyId)
}

/**
 * Whether a station of the company may go on the hex beside the homes reserved there. One of
 * Arnhem and Venlo keeps a space for the NRS (§8.3.2.1).
 */
export function hasUnreservedSpace(
    state: CityState,
    locationId: string,
    companyId?: string
): boolean {
    const spaces = unclaimedSpaces(state, locationId, companyId)
    if (spaces < 1) return false
    if (companyId === NrsId || !NrsSecondHomes1839.includes(locationId) || !nrsHomePending(state))
        return true
    return (
        spaces > 1 ||
        NrsSecondHomes1839.some(
            (id) => id !== locationId && unclaimedSpaces(state, id, undefined) > 0
        )
    )
}

/** Arnhem and Venlo where the NRS's second home still fits (§8, Table 14.1). */
export function nrsSecondHomeIds(state: CityState): string[] {
    return NrsSecondHomes1839.filter((id) => hasUnreservedSpace(state, id, NrsId))
}

/**
 * The NRS's second home once the other homes leave it only one of Arnhem and Venlo, held for it
 * as a reserved hex is (§8.3.2.1).
 */
export function nrsForcedHome(state: CityState): HexReservation | undefined {
    if (!nrsHomePending(state)) return undefined
    const [only, ...others] = nrsSecondHomeIds(state)
    return only && !others.length ? { companyId: NrsId, locationId: only } : undefined
}

export function isBigOrOo(locationId: string): boolean {
    return BigCityIds1839.includes(locationId) || OoIds1839.includes(locationId)
}

const CityIds: readonly string[] = Map1839.definition.locations
    .filter((location) => location.preprintedTile.nodes.some((node) => node.kind === 'city'))
    .map((location) => location.id)

/** Whether homes reserved on both hexes still leave the NRS its second home (§8.3.2.1). */
function leavesNrsHome(state: CityState, first: string, second: string): boolean {
    if (![first, second].every((id) => NrsSecondHomes1839.includes(id)) || !nrsHomePending(state))
        return true
    return [first, second].some((id) => unclaimedSpaces(state, id, undefined) > 1)
}

/** Every hex a local may reserve a home on now (§7.5). */
export function openHomeIds(state: CityState): string[] {
    return CityIds.filter((locationId) => hasUnreservedSpace(state, locationId))
}

/** The pairs of homes a local may reserve, only one of them a big city or an OO hex (§7.5). */
export function homePairs(state: CityState): [string, string][] {
    const open = openHomeIds(state)
    return open.flatMap((first, index) =>
        open
            .slice(index + 1)
            .filter(
                (second) =>
                    !(isBigOrOo(first) && isBigOrOo(second)) && leavesNrsHome(state, first, second)
            )
            .map((second): [string, string] => [first, second])
    )
}

export function isHomePair(state: CityState, homes: readonly string[]): boolean {
    const [first, second] = homes
    return (
        homes.length === 2 &&
        first !== second &&
        !(isBigOrOo(first) && isBigOrOo(second)) &&
        leavesNrsHome(state, first, second) &&
        homes.every((id) => CityIds.includes(id) && hasUnreservedSpace(state, id))
    )
}

/** What a yellow tile pays on the hex, for a home with no value yet (§7.5). */
function yellowRevenue(locationId: string): number {
    if (locationId === 'G10') return 40
    return isBigOrOo(locationId) ? 30 : 20
}

/** A home hex's revenue as its local floats (§7.5). */
export function homeRevenue(state: CityState, locationId: string): number {
    const value = Math.max(
        0,
        ...cityNodes(state, locationId).map((node) =>
            node.revenue.kind === 'fixed' ? node.revenue.amount : 0
        )
    )
    return value || yellowRevenue(locationId)
}

/** The homes a local has reserved, each with the revenue its fee is set from (§7.5). */
export function homeFeeRevenues(
    state: CityState,
    companyId: string
): { locationId: string; revenue: number }[] {
    return (state.hexReservations ?? [])
        .filter((reservation) => reservation.companyId === companyId)
        .map(({ locationId }) => ({ locationId, revenue: homeRevenue(state, locationId) }))
}

/** The fee a local pays as it floats: twice its two homes' revenue (§7.5). */
export function homeFee(state: CityState, companyId: string): number {
    return homeFeeRevenues(state, companyId).reduce((sum, { revenue }) => sum + 2 * revenue, 0)
}
