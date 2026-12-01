import * as Type from 'typebox'
import {
    assert,
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { BoardSize } from '../model/boardSize.js'

export enum FirstPlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export type PonteGameConfig = Type.Static<typeof PonteGameConfig>
export const PonteGameConfig = Type.Object({
    size: Type.Optional(Type.Enum(BoardSize)),
    pieRule: Type.Optional(Type.Boolean()),
    firstPlayer: Type.Optional(Type.Enum(FirstPlayer))
})

export const PonteGameConfigOptions: GameConfigOptions = [
    {
        id: 'size',
        type: ConfigOptionType.List,
        name: 'Board',
        description: 'How many squares to a side. The published game is played on 10 × 10.',
        default: BoardSize.Ten,
        options: [
            {
                name: '8 × 8',
                value: BoardSize.Eight,
                description: '64 squares: a short game.'
            },
            {
                name: '10 × 10',
                value: BoardSize.Ten,
                description: 'The board of the published game.'
            },
            {
                name: '12 × 12',
                value: BoardSize.Twelve,
                description: '144 squares, as Brettspielnetz plays it: more room for tactics.'
            }
        ],
        alwaysShow: true
    },
    {
        id: 'pieRule',
        type: ConfigOptionType.Boolean,
        name: 'Pie rule',
        description:
            'The first player places two light tiles; the other player then chooses to play dark, placing two dark tiles, or to swap and take light. Dark plays next.',
        default: true
    },
    {
        id: 'firstPlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who places the two opening light tiles.',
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

export function boardSizeFromConfig(config: GameConfig): BoardSize {
    if (config.size === undefined) return BoardSize.Ten
    const size = Object.values(BoardSize).find((known) => known === config.size)
    assertExists(size, `Unknown board size ${String(config.size)}`)
    return size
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
