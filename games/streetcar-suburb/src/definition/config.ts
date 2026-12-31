import * as Type from 'typebox'
import {
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { LinePenalty } from '../model/penalty.js'

export enum FirstPlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export type StreetcarGameConfig = Type.Static<typeof StreetcarGameConfig>
export const StreetcarGameConfig = Type.Object({
    penalty: Type.Optional(Type.Enum(LinePenalty)),
    firstPlayer: Type.Optional(Type.Enum(FirstPlayer))
})

const PENALTY_CHOICES = [
    {
        name: '−5',
        value: LinePenalty.Lower,
        description:
            "Lower than the printed rule: a new line into the other player's streets costs less, for a more aggressive game."
    },
    {
        name: '−10',
        value: LinePenalty.Standard,
        description: 'The printed rule.'
    },
    {
        name: '−15',
        value: LinePenalty.Higher,
        description:
            "Higher than the printed rule: a new line into the other player's streets costs more, for a game that turns on building."
    }
]

export const StreetcarGameConfigOptions: GameConfigOptions = [
    {
        id: 'penalty',
        type: ConfigOptionType.List,
        name: 'Penalty per line',
        description: `Points each player loses at the end for every separate streetcar line they have. ${PENALTY_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(' ')}`,
        default: LinePenalty.Standard,
        options: PENALTY_CHOICES,
        alwaysShow: true
    },
    {
        id: 'firstPlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who draws the opening lines, in red.',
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

export class StreetcarConfigurator extends BaseConfigurator {
    schema = StreetcarGameConfig
    options = StreetcarGameConfigOptions
}

export function penaltyFromConfig(config: GameConfig): LinePenalty {
    if (config.penalty === undefined) return LinePenalty.Standard
    const penalty = Object.values(LinePenalty).find((known) => known === config.penalty)
    assertExists(penalty, `Unknown line penalty ${String(config.penalty)}`)
    return penalty
}

export function firstPlayerFromConfig(config: GameConfig): FirstPlayer {
    if (config.firstPlayer === undefined) return FirstPlayer.Random
    const choice = Object.values(FirstPlayer).find((known) => known === config.firstPlayer)
    assertExists(choice, `Unknown choice of first player ${String(config.firstPlayer)}`)
    return choice
}
