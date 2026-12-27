import { assertExists } from '@tabletop/common'
import { Terrain, type Land, type Side, type TileId } from '@tabletop/roads-and-boats'
import riverShapes from './riverShapes.json' with { type: 'json' }

export type RiverShape = {
    readonly banks: readonly {
        readonly halves: readonly number[]
        readonly outline: string
        readonly site: readonly number[]
        readonly pockets: readonly (readonly number[])[]
    }[]
    readonly waters: readonly {
        readonly sides: readonly number[]
        readonly outline: string
        readonly moorings: readonly (readonly number[])[]
    }[]
}

const RIVER_SHAPES: Readonly<Record<string, RiverShape>> = riverShapes

// How a tile's picture is laid: mirrored first, then turned clockwise by so many sides.
export type TileArt = {
    readonly name: string
    readonly turn: number
    readonly mirrored: boolean
}

const VARIANTS: Record<Terrain, number> = {
    [Terrain.Woods]: 5,
    [Terrain.Pasture]: 9,
    [Terrain.Rock]: 6,
    [Terrain.Mountain]: 5,
    [Terrain.Desert]: 5,
    [Terrain.Sea]: 8,
    [Terrain.Polder]: 5,
    [Terrain.City]: 1
}

export function hashOf(text: string): number {
    let hash = 7
    for (const letter of text) hash = (hash * 31 + letter.charCodeAt(0) * 17) % 65521
    return hash
}

export function layHalf(half: number, { turn, mirrored }: TileArt): number {
    const start = mirrored ? 7 - half : half
    return (start + turn * 2 + 12) % 12
}

function laySide(side: Side, { turn, mirrored }: Omit<TileArt, 'name'>): Side {
    const start = mirrored ? 3 - side : side
    return (start + turn + 6) % 6
}

function sidesText(rivers: readonly (readonly Side[])[]): string {
    return rivers
        .map((sides) => sides.toSorted((a, b) => a - b).join(''))
        .toSorted()
        .join('/')
}

const TURNS = [0, 1, 2, 3, 4, 5] as const

function riverArts(terrain: Terrain, rivers: readonly (readonly Side[])[]): TileArt[] {
    const wanted = sidesText(rivers)
    const names = Object.keys(RIVER_SHAPES).filter((name) => name.startsWith(`${terrain}-river`))
    const laid = (mirrored: boolean) =>
        names.flatMap((name) => {
            const { waters } = RIVER_SHAPES[name]
            const turn = TURNS.find(
                (candidate) =>
                    sidesText(
                        waters.map(({ sides }) =>
                            sides.map((side) => laySide(side, { turn: candidate, mirrored }))
                        )
                    ) === wanted
            )
            return turn === undefined ? [] : [{ name, turn, mirrored }]
        })
    const upright = laid(false)
    return upright.length > 0 ? upright : laid(true)
}

export function artOf(land: Land, id: TileId): TileArt {
    const { terrain, rivers } = land.tile(id)
    const shown = land.terrain(id)
    const hash = hashOf(id)
    if (rivers && rivers.length > 0) {
        const arts = riverArts(shown, rivers)
        const art = arts[hash % arts.length]
        assertExists(art, `There is no picture of ${shown} with a river through ${rivers}`)
        return art
    }
    if (terrain === Terrain.City) return { name: 'city', turn: 0, mirrored: false }
    const variant = String((hash % VARIANTS[shown]) + 1).padStart(2, '0')
    const wet = terrain === Terrain.Polder && land.isSea(id) ? '-wet' : ''
    return { name: `${shown}${wet}-${variant}`, turn: hash % 6, mirrored: false }
}

export function shapeOf({ name }: TileArt): RiverShape | undefined {
    return RIVER_SHAPES[name]
}
