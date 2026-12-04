import { assertExists } from '@tabletop/common'
import { StandardTileCatalog, TileCatalog1880, TileSet, type TileFace } from '@tabletop/18xx'

// 1880 China's own tiles, labels and stop rule are shared with 1880 Romania from the family.
export {
    BeijingLabel,
    OOLabel,
    ShanghaiLabel,
    TileCatalog1880,
    preservesStops1880
} from '@tabletop/18xx'

export const TileColorOrder1880: readonly string[] = ['white', 'yellow', 'green', 'brown', 'gray']

/** The tile manifest's counts (p. 23). */
const StandardCounts: Readonly<Record<string, number>> = {
    '5': 6,
    '6': 6,
    '7': 5,
    '8': 15,
    '9': 15,
    '14': 4,
    '15': 8,
    '16': 2,
    '17': 1,
    '18': 1,
    '19': 2,
    '20': 2,
    '23': 4,
    '24': 4,
    '25': 3,
    '26': 2,
    '27': 2,
    '28': 2,
    '29': 2,
    '30': 1,
    '31': 1,
    '57': 6,
    '63': 6,
    '455': 3,
    '611': 3,
    '619': 4,
    '887': 5,
    '888': 3,
    '895': 3
}
const TitleCounts: Readonly<Record<string, number>> = {
    '235': 5,
    '8850': 5,
    '8851': 6,
    '8852': 6,
    '8854': 2,
    '8855': 2,
    '8856': 2,
    '8857': 2,
    '8858': 2,
    '8860': 1,
    '8861': 1,
    '8862': 1,
    '8863': 1,
    '8864': 1,
    '8865': 1,
    '8866': 3,
    '8871': 3,
    '8872': 2,
    '8873': 2,
    '8874': 2,
    '8875': 1,
    '8877': 1,
    '8878': 1,
    '8879': 1,
    '8880': 1,
    '8886': 1,
    '8887': 1,
    '8888': 1
}

export const TileSet1880 = new TileSet(
    {
        id: '1880:standard',
        entries: [
            ...Object.entries(StandardCounts).map(([number, count]) => ({
                id: number,
                faceDefinitionIds: [`18xx:${number}`],
                count
            })),
            ...Object.entries(TitleCounts).map(([number, count]) => ({
                id: number,
                faceDefinitionIds: [`1880:${number}`],
                count
            }))
        ]
    },
    [StandardTileCatalog, TileCatalog1880]
)

export function tileFace1880(definitionId: string): TileFace {
    const definition = TileSet1880.definitions.find((tile) => tile.id === definitionId)
    assertExists(definition, `Unknown 1880 tile ${definitionId}`)
    return definition.face
}
