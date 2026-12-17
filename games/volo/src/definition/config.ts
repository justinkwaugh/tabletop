import * as Type from 'typebox'
import {
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'

export enum FirstPlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export type VoloGameConfig = Type.Static<typeof VoloGameConfig>
export const VoloGameConfig = Type.Object({
    firstPlayer: Type.Optional(Type.Enum(FirstPlayer))
})

export const VoloGameConfigOptions: GameConfigOptions = [
    {
        id: 'firstPlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who plays the yellow birds and moves first.',
        default: FirstPlayer.Random,
        options: [
            {
                name: 'Random',
                value: FirstPlayer.Random,
                description: 'The first player is drawn by lot.'
            },
            {
                name: 'Game creator',
                value: FirstPlayer.Creator,
                description: 'The player who created the game goes first.'
            },
            {
                name: 'Opponent',
                value: FirstPlayer.Opponent,
                description: "The creator's opponent goes first."
            }
        ],
        alwaysShow: true
    }
]

export class VoloConfigurator extends BaseConfigurator {
    schema = VoloGameConfig
    options = VoloGameConfigOptions
}

export function firstPlayerFromConfig(config: GameConfig): FirstPlayer {
    if (config.firstPlayer === undefined) return FirstPlayer.Random
    const choice = Object.values(FirstPlayer).find((known) => known === config.firstPlayer)
    assertExists(choice, `Unknown choice of first player ${String(config.firstPlayer)}`)
    return choice
}
