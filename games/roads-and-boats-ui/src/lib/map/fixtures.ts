import {
    tileOf,
    type Building,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type TileId
} from '@tabletop/roads-and-boats'
import { siteOf } from './anatomy.js'
import type { Point } from './geometry.js'

export type Sited = {
    readonly building: Building
    readonly at: Point
    readonly size: number
}

export function sitedBuildings({ buildings }: HydratedRoadsAndBoatsGameState, land: Land): Sited[] {
    return buildings.map((building) => ({ building, ...siteOf(land, building, buildings) }))
}

export type HomeTile = { readonly playerId: string; readonly tile: TileId }

export function homeTiles({ players }: HydratedRoadsAndBoatsGameState): HomeTile[] {
    return players.flatMap(({ playerId, home }) =>
        home === undefined ? [] : [{ playerId, tile: tileOf(home) }]
    )
}
