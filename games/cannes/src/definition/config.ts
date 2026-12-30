import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import type { CannesOptions } from '../model/gameState.js'

export type CannesGameConfig = Type.Static<typeof CannesGameConfig>
export const CannesGameConfig = Type.Object({
    pirateShip: Type.Optional(Type.Boolean()),
    storedTiles: Type.Optional(Type.Boolean())
})

export const CannesGameConfigOptions: GameConfigOptions = [
    {
        id: 'pirateShip',
        type: ConfigOptionType.Boolean,
        name: 'Pirate ship',
        description:
            'From the mini expansion: a pirate ship calls at the parties, where a script, a star or special effects can be shown as a pre-release for €4 million.',
        default: false
    },
    {
        id: 'storedTiles',
        type: ConfigOptionType.Boolean,
        name: 'Storing tiles',
        description:
            'From the mini expansion: instead of laying a tile, a player can keep one on two days of their week schedule and lay it in a later turn.',
        default: false
    }
]

export class CannesConfigurator extends BaseConfigurator {
    schema = CannesGameConfig
    options = CannesGameConfigOptions
}

export function optionsFromConfig(config: GameConfig): CannesOptions {
    return {
        pirateShip: config.pirateShip === true,
        storedTiles: config.storedTiles === true
    }
}
