import * as Type from 'typebox'
import {
    assert,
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

export type PonteGameConfig = Type.Static<typeof PonteGameConfig>
export const PonteGameConfig = Type.Object({
    pieRule: Type.Optional(Type.Boolean()),
    firstPlayer: Type.Optional(Type.Enum(FirstPlayer))
})

export const PonteGameConfigOptions: GameConfigOptions = [
    {
        id: 'pieRule',
        type: ConfigOptionType.Boolean,
        name: 'Pie rule',
        description:
            'The first player places two white tiles; the other player then chooses to play red, placing two red tiles, or to swap and take white. Red plays next.',
        default: true
    },
    {
        id: 'firstPlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who places the two opening white tiles.',
        default: FirstPlayer.Random,
        options: [
            { name: 'Random', value: FirstPlayer.Random, description: 'Drawn by lot.' },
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

export class PonteConfigurator extends BaseConfigurator {
    schema = PonteGameConfig
    options = PonteGameConfigOptions
}

export function pieRuleFromConfig(config: GameConfig): boolean {
    if (config.pieRule === undefined) return true
    assert(
        typeof config.pieRule === 'boolean',
        `Unknown pie rule setting ${String(config.pieRule)}`
    )
    return config.pieRule
}

export function firstPlayerFromConfig(config: GameConfig): FirstPlayer {
    if (config.firstPlayer === undefined) return FirstPlayer.Random
    const choice = Object.values(FirstPlayer).find((known) => known === config.firstPlayer)
    assertExists(choice, `Unknown choice of first player ${String(config.firstPlayer)}`)
    return choice
}
