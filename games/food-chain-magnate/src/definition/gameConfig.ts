import * as Type from 'typebox'
import {
    ConfigOptionType,
    assertExists,
    type GameConfig,
    type GameConfigOptions,
    type ListConfigOption
} from '@tabletop/common'

export enum GameLength {
    Full = 'full',
    Introductory = 'introductory',
    IntroductoryWithMilestones = 'introductoryMilestones'
}

const lengthOption: ListConfigOption = {
    id: 'game',
    type: ConfigOptionType.List,
    name: 'Game',
    description:
        'The introductory games are the shorter ones the rulebook advises for a first play.',
    default: GameLength.Full,
    options: [
        {
            name: 'Food Chain Magnate',
            value: GameLength.Full,
            description: 'Milestones, salaries and a bank that breaks twice.'
        },
        {
            name: 'Introductory',
            value: GameLength.Introductory,
            description: 'No milestones, no salaries, and the game ends when the bank first breaks.'
        },
        {
            name: 'Introductory with milestones',
            value: GameLength.IntroductoryWithMilestones,
            description: 'The introductory game with the milestone cards added.'
        }
    ]
}

export type FoodChainGameConfig = Type.Static<typeof FoodChainGameConfig>
export const FoodChainGameConfig = Type.Object({
    game: Type.Optional(Type.Enum(GameLength))
})

export const FoodChainGameConfigOptions: GameConfigOptions = [lengthOption]

export type Rules = {
    milestones: boolean
    salaries: boolean
    reserve: boolean
}

export function gameLengthOf(config: GameConfig | undefined): GameLength {
    const chosen = config?.game ?? GameLength.Full
    const length = Object.values(GameLength).find((candidate) => candidate === chosen)
    assertExists(length, `No game length ${chosen}`)
    return length
}

export function rulesOf(config: GameConfig | undefined): Rules {
    const length = gameLengthOf(config)
    return {
        milestones: length !== GameLength.Introductory,
        salaries: length === GameLength.Full,
        reserve: length === GameLength.Full
    }
}
