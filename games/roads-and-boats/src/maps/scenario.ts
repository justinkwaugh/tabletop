import { assertExists, distanceAxial } from '@tabletop/common'
import type { Goods } from '../components/goods.js'
import type { Module } from '../components/modules.js'
import { Terrain } from '../components/terrain.js'
import type { Irrigation, RailId } from '../model/land.js'
import { tileCoords, tileId, type Tile, type TileId } from '../model/tiles.js'

export type HomeRule =
    | { readonly groups: readonly (readonly TileId[])[] }
    | { readonly eitherSideOf: number }
    | { readonly notOnRow: number }
    | { readonly onOrNextTo: Terrain }
    | { readonly onlyOn: readonly Terrain[] }

export type Scenario = {
    readonly id: string
    readonly name: string
    readonly players: number
    // &Cetera's maps are played with the rules shown beside them, unless they are marked as also
    // playable without. The publisher's site says the same of Archipelago, and that Finland and
    // Mississippi for Four need Planes & Trains.
    readonly requires?: readonly Module[]
    readonly suggests?: readonly Module[]
    readonly firstRow?: number
    readonly rows: readonly (readonly [number, string])[]
    readonly homes?: HomeRule
    readonly rails?: readonly RailId[]
    readonly irrigation?: Irrigation
    readonly extra?: Goods
    readonly neutralBricks?: number
}

export const PASTURES_SINK: Irrigation = {
    into: { [Terrain.Desert]: Terrain.Pasture, [Terrain.Pasture]: Terrain.Sea }
}

const TERRAIN_LETTERS: Readonly<Record<string, Terrain>> = {
    w: Terrain.Woods,
    p: Terrain.Pasture,
    r: Terrain.Rock,
    m: Terrain.Mountain,
    d: Terrain.Desert,
    s: Terrain.Sea,
    o: Terrain.Polder,
    c: Terrain.City
}

function parseTile(id: TileId, text: string): Tile {
    const terrain = TERRAIN_LETTERS[text[0]]
    assertExists(terrain, `${text} is not a tile`)
    const rivers = text
        .slice(1)
        .split('/')
        .filter((sides) => sides.length > 0)
        .map((sides) => [...sides].map(Number))
    return { id, terrain, ...(rivers.length > 0 ? { rivers } : {}) }
}

export function tilesOf({ rows, firstRow = 0 }: Pick<Scenario, 'rows' | 'firstRow'>): Tile[] {
    return rows.flatMap(([firstColumn, text], index) =>
        text
            .split(' ')
            .flatMap((token, column) =>
                token === '.'
                    ? []
                    : [parseTile(tileId({ q: firstColumn + column, r: firstRow + index }), token)]
            )
    )
}

export type HomeSites = {
    readonly homeSites?: TileId[][]
    readonly barredHomes?: TileId[]
}

function landTiles(tiles: readonly Tile[]): TileId[] {
    return tiles
        .filter(({ terrain }) => terrain !== Terrain.Sea && terrain !== Terrain.Polder)
        .map(({ id }) => id)
}

function farFrom(terrain: Terrain, tiles: readonly Tile[]): TileId[] {
    const wanted = tiles.filter((tile) => tile.terrain === terrain).map(({ id }) => tileCoords(id))
    return tiles
        .filter(({ id }) => wanted.every((place) => distanceAxial(place, tileCoords(id)) > 1))
        .map(({ id }) => id)
}

export function homeSitesOf(
    { homes }: Pick<Scenario, 'homes'>,
    tiles: readonly Tile[],
    playerCount: number
): HomeSites {
    if (homes === undefined) return {}
    if ('notOnRow' in homes) {
        const barred = tiles.filter(({ id }) => tileCoords(id).r === homes.notOnRow)
        return { barredHomes: barred.map(({ id }) => id) }
    }
    if ('onOrNextTo' in homes) return { barredHomes: farFrom(homes.onOrNextTo, tiles) }
    if ('onlyOn' in homes) {
        const barred = tiles.filter(({ terrain }) => !homes.onlyOn.includes(terrain))
        return { barredHomes: barred.map(({ id }) => id) }
    }
    const groups =
        'groups' in homes
            ? homes.groups.map((group) => [...group])
            : [-1, 1].map((side) =>
                  landTiles(tiles).filter(
                      (id) => Math.sign(tileCoords(id).q - homes.eitherSideOf) === side
                  )
              )
    return groups.length < playerCount ? {} : { homeSites: groups }
}
