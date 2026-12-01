import {
    StandardTileCatalog,
    TileCatalog,
    TileSet,
    createCityTileFace as cityFace,
    createOffboardTileFace as offboardFace,
    type TileDefinition,
    type TileFace
} from '@tabletop/18xx'
import { KLabel1848 } from './map.js'

function titleTile(printedNumber: string, face: TileFace): TileDefinition {
    return { id: `1848:${printedNumber}`, printedNumber, aliases: [], scope: '1848', face }
}

export const TasmaniaTileId1848 = '1848:241'

/** 1848's own tiles: the green K cities and the Tasmania harbour (tile manifest, p. 16). */
export const TileCatalog1848 = new TileCatalog([
    titleTile('236', cityFace('green', [0, 1, 3], 40, 2, [KLabel1848])),
    titleTile('237', cityFace('green', [0, 5, 3], 40, 2, [KLabel1848])),
    titleTile('238', cityFace('green', [0, 1, 2], 40, 2, [KLabel1848])),
    titleTile('241', {
        ...offboardFace([1, 2], { kind: 'fixed', amount: 50 }),
        color: 'blue',
        labels: ['TAS'],
        symbols: ['port']
    })
])

/** The tile manifest's counts (p. 16). */
const StandardCounts: Readonly<Record<string, number>> = {
    '1': 1,
    '2': 1,
    '5': 3,
    '6': 4,
    '7': 4,
    '8': 9,
    '9': 12,
    '14': 3,
    '15': 6,
    '16': 1,
    '18': 1,
    '19': 1,
    '20': 1,
    '23': 2,
    '24': 2,
    '25': 2,
    '26': 1,
    '27': 1,
    '28': 1,
    '29': 1,
    '30': 1,
    '31': 1,
    '39': 1,
    '40': 1,
    '41': 1,
    '42': 1,
    '43': 1,
    '44': 1,
    '45': 1,
    '46': 1,
    '47': 1,
    '55': 1,
    '56': 1,
    '57': 3,
    '59': 2,
    '64': 1,
    '65': 1,
    '66': 1,
    '67': 1,
    '68': 1,
    '69': 1,
    '70': 1,
    '235': 3,
    '239': 3,
    '240': 2,
    '611': 4,
    '915': 1
}
const TitleCounts: Readonly<Record<string, number>> = { '236': 1, '237': 1, '238': 2, '241': 1 }

export const TileSet1848 = new TileSet(
    {
        id: '1848:standard',
        entries: [
            ...Object.entries(StandardCounts).map(([number, count]) => ({
                id: number,
                faceDefinitionIds: [`18xx:${number}`],
                count
            })),
            ...Object.entries(TitleCounts).map(([number, count]) => ({
                id: number,
                faceDefinitionIds: [`1848:${number}`],
                count
            }))
        ]
    },
    [StandardTileCatalog, TileCatalog1848]
)
