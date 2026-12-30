import {
    tileOf,
    type Building,
    type HydratedRoadsAndBoatsGameState,
    type Transporter
} from '@tabletop/roads-and-boats'
import { standLayout } from '$lib/pieces/standLayout.js'
import { buildingBody } from '$lib/pieces/buildingBody.js'
import type { Standing } from './arrangement.js'
import { sitedBuildings } from './fixtures.js'
import { edgeMiddle, type Point } from './geometry.js'
import { bridgeSpan, crossing } from './ways.js'

type State = HydratedRoadsAndBoatsGameState

export type Unplayed = {
    readonly transporterIds: ReadonlySet<string>
    readonly buildingIds: ReadonlySet<string>
    readonly lanes: readonly string[]
    readonly bridges: readonly string[]
    readonly walls: readonly string[]
}

export function unplayedIn(shown: State, recorded: State, playerId: string): Unplayed {
    // What the factories of the others will have made matters where the player is or was.
    const own = new Set(
        [shown, recorded].flatMap((state) =>
            state.transportersOf(playerId).map(({ place }) => tileOf(place))
        )
    )
    const lookOf = ({ type, strengthened, ore, batchesMade, place }: Building) =>
        JSON.stringify([type, strengthened, ore, own.has(tileOf(place)) ? batchesMade : 0])
    const wallsOf = ({ walls }: State) =>
        new Map(walls.map(({ edge, strength }) => [edge, strength]))
    const [walls, recordedWalls] = [shown, recorded].map(wallsOf)
    const added = <Id extends string>(ids: readonly Id[], before: readonly Id[]) =>
        ids.filter((id) => !before.includes(id))
    return {
        transporterIds: changed(shown.transporters, recorded.transporters, standingOf),
        buildingIds: changed(shown.buildings, recorded.buildings, lookOf),
        lanes: [
            ...added(shown.roads, recorded.roads),
            ...added(shown.powerLines, recorded.powerLines)
        ],
        bridges: added(shown.bridges, recorded.bridges),
        walls: [...new Set([...walls.keys(), ...recordedWalls.keys()])].filter(
            (edge) => walls.get(edge) !== recordedWalls.get(edge)
        )
    }
}

function changed<Piece extends { id: string }>(
    shown: readonly Piece[],
    recorded: readonly Piece[],
    look: (piece: Piece) => string
): ReadonlySet<string> {
    const before = new Map(recorded.map((piece) => [piece.id, look(piece)]))
    return new Set(
        shown.filter((piece) => before.get(piece.id) !== look(piece)).map(({ id }) => id)
    )
}

function standingOf({ place, dock, aboard, cargo, flock }: Transporter): string {
    return JSON.stringify([place, dock, aboard, cargo, flock])
}

const CORNER = 0.42

export function unplayedSpots(
    { transporterIds, buildingIds, lanes, bridges, walls }: Unplayed,
    standing: readonly Standing[],
    state: State
): { readonly key: string; readonly at: Point }[] {
    const land = state.land()
    const cornerOf = ({ x, y }: Point, width: number, height: number): Point => ({
        x: x + width * CORNER,
        y: y - height * CORNER
    })
    return [
        ...standing
            .filter(({ transporters, rider }) =>
                [...transporters, rider].some((one) => one && transporterIds.has(one.id))
            )
            .map(({ key, at, scale, transporters }) => {
                const { width, height } = standLayout(transporters[0], transporters.length)
                return { key, at: cornerOf(at, width * scale, height * scale) }
            }),
        ...sitedBuildings(state, land)
            .filter(({ building }) => buildingIds.has(building.id))
            .map(({ building, at, size }) => {
                const { width, height } = buildingBody(building, size)
                return { key: building.id, at: cornerOf(at, width, height) }
            }),
        ...lanes.map((id) => ({ key: id, at: crossing(land.lane(id)) })),
        ...bridges.map((id) => ({ key: id, at: bridgeSpan(land, id).middle })),
        ...walls.map((id) => ({ key: id, at: edgeMiddle(id) }))
    ]
}
