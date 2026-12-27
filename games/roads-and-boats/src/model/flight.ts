import * as Type from 'typebox'
import { BuildingType } from '../components/buildings.js'
import { Good, countIn, mergeGoods, Goods } from '../components/goods.js'
import { TransporterKind } from '../components/transporters.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { PlaceId, tileOf, type Land } from './land.js'
import { carriedOn, gatherGeese, settleAt, settleGeese } from './journey.js'
import { mayTravel, willingGeese } from './movement.js'
import { lessGood } from './payment.js'
import { holds, takeGoods } from './stacks.js'
import type { TileId } from './tiles.js'
import type { Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type Drop = Type.Static<typeof Drop>
export const Drop = Type.Object({ place: PlaceId, goods: Goods })

export type Flight = {
    readonly transporterId: string
    readonly to: PlaceId
    readonly drops: readonly Drop[]
    readonly geese: number
}

export function mayLandOn(state: State, tile: TileId): boolean {
    const buildings = state.buildingsOn(tile)
    if (buildings.some(({ type }) => type === BuildingType.Airport)) return true
    return buildings.length === 0 && countIn(state.goodsOn(tile), Good.Goose) === 0
}

export function landingPlaces(state: State, land: Land = state.land()): PlaceId[] {
    return land.tiles.flatMap(({ id }) => (mayLandOn(state, id) ? land.banks(id) : []))
}

export function dropPlaces(land: Land): PlaceId[] {
    return land.tiles.flatMap(({ id }) => (land.isSea(id) ? [] : land.banks(id)))
}

export function mayFly(plane: Transporter): boolean {
    return plane.kind === TransporterKind.Plane && plane.trip === undefined && mayTravel(plane)
}

export function flightProblem(
    state: State,
    playerId: string,
    { transporterId, to, drops, geese }: Flight,
    land: Land = state.land()
): string | undefined {
    const plane = state.transporter(transporterId)
    if (plane.playerId !== playerId) return 'That is not your transporter'
    if (plane.kind !== TransporterKind.Plane) return 'Only planes fly'
    if (!mayFly(plane)) return 'It cannot fly this turn'
    if (state.passengerOf(plane.id)) return 'A plane cannot carry a transporter'
    if (geese > willingGeese(state, plane, land)) return 'There are not that many geese'
    const flying = mergeGoods(plane.cargo, geese > 0 ? [{ good: Good.Goose, count: geese }] : [])
    if (!holds(flying, mergeGoods(...drops.map(({ goods }) => goods)))) {
        return 'The plane does not carry that'
    }
    const onLand = dropPlaces(land)
    if (drops.some(({ place }) => !onLand.includes(place))) return 'Goods are dropped on land'
    if (land.isRiver(to) || !land.isPlace(to)) return 'It cannot land there'
    return mayLandAfter(state, plane, to, drops, geese)
}

function mayLandAfter(
    state: State,
    plane: Transporter,
    to: PlaceId,
    drops: Flight['drops'],
    geese: number
): string | undefined {
    const tile = tileOf(to)
    const buildings = state.buildingsOn(tile)
    if (buildings.some(({ type }) => type === BuildingType.Airport)) return undefined
    if (buildings.length > 0) return 'A plane cannot land beside a building'
    const dropped = drops
        .filter(({ place }) => tileOf(place) === tile)
        .reduce((sum, { goods }) => sum + countIn(goods, Good.Goose), 0)
    const leaving = tile === tileOf(plane.place) ? geese : 0
    const waiting = countIn(state.goodsOn(tile), Good.Goose) - leaving + dropped
    return waiting > 0 ? 'A plane cannot land among geese' : undefined
}

export function fly(state: State, { transporterId, to, drops, geese }: Flight) {
    const plane = state.transporter(transporterId)
    const flock = gatherGeese(state, plane, geese)
    for (const { place, goods } of drops) {
        const leaving = Math.min(countIn(flock, Good.Goose), countIn(goods, Good.Goose))
        const loaded = lessGood(goods, Good.Goose, leaving)
        const falling = [
            ...takeGoods(plane.cargo, loaded),
            ...(leaving > 0 ? takeGoods(flock, [{ good: Good.Goose, count: leaving }]) : [])
        ]
        state.drop(place, carriedOn(plane, falling))
    }
    settleAt(state, plane, { place: to }, { steps: 1, ended: true })
    settleGeese(state, plane, flock)
}

export function tilesOfFlight(state: State, { transporterId, to, drops }: Flight): TileId[] {
    const from = tileOf(state.transporter(transporterId).place)
    return [from, tileOf(to), ...drops.map(({ place }) => tileOf(place))]
}
