import { assertExists, type AxialCoordinates } from '@tabletop/common'

export enum Terrain {
    Forest = 'forest',
    Grass = 'grass',
    Mountain = 'mountain',
    Sea = 'sea'
}

export const TILE_IDS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const
export type TileId = (typeof TILE_IDS)[number]

// The box holds four copies of each of these, one map printed on either side.
export const TILE_PAIRS: readonly (readonly [TileId, TileId])[] = [
    ['1', '2'],
    ['3', '4'],
    ['5', '6'],
    ['7', '8']
]
export const TILE_COPIES = 4
export const TILE_RADIUS = 4

export const ROTATIONS = [0, 1, 2, 3, 4, 5] as const
export type Rotation = (typeof ROTATIONS)[number]

export type TileHex = AxialCoordinates & { terrain: Terrain; explorable: boolean }

// Columns from left to right, each from top to bottom. A small letter is printed with an
// exploration hex.
const COLUMNS: Record<TileId, readonly string[]> = {
    '1': [
        'SSGGF',
        'SGGgFF',
        'SSGGSFG',
        'FFGGSFFF',
        'FFGGGSSSF',
        'FFFGGFFF',
        'MMFGMFM',
        'MMMmMM',
        'FFFGG'
    ],
    '2': [
        'FGGFG',
        'FmGGFF',
        'FMMMFFS',
        'GMMMMFFS',
        'GGGFFMMFS',
        'SSSSmFSS',
        'FGFFGFF',
        'FFFGFF',
        'FFGGF'
    ],
    '3': [
        'GFGGF',
        'FFFGFM',
        'FMFFGFM',
        'GGmMMFFG',
        'FGFMMMFFF',
        'FFGGGMFF',
        'SFGFfFS',
        'SSSFFS',
        'FSGGG'
    ],
    '4': [
        'FFFGG',
        'GFfFGF',
        'GGFSFFF',
        'SSFFFSMF',
        'FGSGSGMMG',
        'GSSFFGFF',
        'GGFFGFF',
        'GMfFFF',
        'MMFGF'
    ],
    '5': [
        'FFMMM',
        'FfFFMG',
        'SSFFFSF',
        'SFGGFFSF',
        'FFFGFSSFF',
        'FMFFFFFG',
        'MFFFFMF',
        'FGFMmM',
        'FGGFF'
    ],
    '6': [
        'GGGMG',
        'GGSSMF',
        'GGFFMFF',
        'FFSSmMGF',
        'FfFMMMGFS',
        'FSFMGFFF',
        'FSMMFFF',
        'SGGMMF',
        'GGGMG'
    ],
    '7': [
        'GGGSF',
        'GGGSSS',
        'FFFFSFF',
        'FFFfFGFM',
        'FFFFFGGGM',
        'FSSSSFGG',
        'GSGGSFF',
        'GGFGfF',
        'FFFFF'
    ],
    '8': [
        'FGGGG',
        'GGSGgG',
        'GSGFFFF',
        'FGSSFSSF',
        'FGMFFFFSF',
        'FMMMMMFF',
        'FMmFMMM',
        'MMMFMM',
        'MFFFF'
    ]
}

const LETTERS: Record<string, Terrain> = {
    F: Terrain.Forest,
    G: Terrain.Grass,
    M: Terrain.Mountain,
    S: Terrain.Sea
}

export function tileHexes(tileId: TileId): TileHex[] {
    return COLUMNS[tileId].flatMap((column, index) => {
        const q = index - TILE_RADIUS
        const top = Math.max(-TILE_RADIUS, -TILE_RADIUS - q)
        return [...column].map((letter, row) => {
            const terrain = LETTERS[letter.toUpperCase()]
            assertExists(terrain, `Unknown terrain ${letter}`)
            return { q, r: top + row, terrain, explorable: letter !== letter.toUpperCase() }
        })
    })
}

export function rotateHex(hex: AxialCoordinates, rotation: Rotation): AxialCoordinates {
    let { q, r } = hex
    for (let turn = 0; turn < rotation; turn++) [q, r] = [-r, q + r]
    return { q, r }
}
