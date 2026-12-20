import * as Type from 'typebox'
import {
    ConfigOptionType,
    assertExists,
    type GameConfig,
    type GameConfigOptions,
    type ListConfigOption
} from '@tabletop/common'

export enum GodPool {
    Base = 'base',
    Schism = 'schism',
    SchismSplit = 'schismSplit',
    SchismOnly = 'schismOnly'
}

const godPoolOption: ListConfigOption = {
    id: 'gods',
    type: ConfigOptionType.List,
    name: 'Gods',
    description:
        'Schism is a fan expansion, not by Splotter Spellen, with twelve more gods and the Blacksmith.',
    default: GodPool.Base,
    options: [
        {
            name: 'The Great Zimbabwe',
            value: GodPool.Base,
            description: 'Eight of the twelve gods of the game.'
        },
        {
            name: 'With Schism',
            value: GodPool.Schism,
            description: 'Eight gods drawn from all twenty-four.'
        },
        {
            name: 'Schism Split',
            value: GodPool.SchismSplit,
            description: 'Four gods of the game and four of Schism.'
        },
        {
            name: 'Schism Only',
            value: GodPool.SchismOnly,
            description: 'Eight of the twelve gods of Schism.'
        }
    ]
}

export type ZimbabweGameConfig = Type.Static<typeof ZimbabweGameConfig>
export const ZimbabweGameConfig = Type.Object({
    gods: Type.Optional(Type.Enum(GodPool))
})

export const ZimbabweGameConfigOptions: GameConfigOptions = [godPoolOption]

export function godPoolOf(config: GameConfig | undefined): GodPool {
    const chosen = config?.gods ?? GodPool.Base
    const pool = Object.values(GodPool).find((candidate) => candidate === chosen)
    assertExists(pool, `No god pool ${chosen}`)
    return pool
}
