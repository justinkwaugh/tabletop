import { assertExists } from '@tabletop/common'
import { type Genre, type Item, tileDefinition, type TileId } from '@tabletop/cannes'
import { ITEMS, STILLS, TILES } from './artFiles.js'

function find(files: ReadonlyMap<string, string>, name: string): string {
    const url = files.get(name)
    assertExists(url, `There is no picture ${name}`)
    return url
}

export const cannesArt = find(TILES, 'promenade')

export function tileArt(tileId: TileId): string {
    return find(TILES, tileDefinition(tileId).face)
}

const fileOf = (item: Item): string => (item === 'sciFi' ? 'sci-fi' : item)

export function itemArt(item: Item): string {
    return find(ITEMS, fileOf(item))
}

export function stillArt(genre: Genre): string {
    return find(STILLS, fileOf(genre))
}
