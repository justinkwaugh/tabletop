import * as Type from 'typebox'
import {
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { Layout, Lineup, Setup } from '../model/variants.js'

export enum FirstPlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export type KingsValleyGameConfig = Type.Static<typeof KingsValleyGameConfig>
export const KingsValleyGameConfig = Type.Object({
    board: Type.Optional(Type.Enum(Layout)),
    setup: Type.Optional(Type.Enum(Setup)),
    lineup: Type.Optional(Type.Enum(Lineup)),
    firstPlayer: Type.Optional(Type.Enum(FirstPlayer))
})

const BOARD_CHOICES = [
    {
        name: 'Classic',
        value: Layout.Classic,
        excludes: ['lineup'],
        description: 'The original 5×5 board, a king and four soldiers a side.'
    },
    {
        name: 'Labyrinth',
        value: Layout.Labyrinth,
        excludes: ['lineup'],
        description:
            'A 7×7 board with four fixed pillar stones that stop pieces, a king and six soldiers a side.'
    },
    {
        name: 'Moon Labyrinth',
        value: Layout.MoonLabyrinth,
        excludes: ['lineup'],
        description:
            'The 7×7 board with four pillar stones that move. Each player has three moon tokens; instead of moving a piece, spend one to push a pillar a step along a row or file.'
    },
    {
        name: 'Hex',
        value: Layout.Hex,
        description:
            "King's Valley Hex: a rhombus of 25 hexagons, where pieces slide six ways. A king and four soldiers a side."
    }
]

const LINEUP_CHOICES = [
    {
        name: 'Row',
        value: Lineup.Row,
        description: 'Each side starts along its first row, the king in the middle.'
    },
    {
        name: 'Corners',
        value: Lineup.Corners,
        description:
            'Each king starts in its wide corner, A1 or E5, two soldiers flanking it along each edge.'
    }
]

const SETUP_CHOICES = [
    {
        name: 'Standard',
        value: Setup.Standard,
        description: 'Each king starts among its own soldiers.'
    },
    {
        name: 'Retrieve the King',
        value: Setup.RetrieveTheKing,
        description: "The kings trade places: each starts where the other side's king would."
    }
]

export const KingsValleyGameConfigOptions: GameConfigOptions = [
    {
        id: 'board',
        type: ConfigOptionType.List,
        name: 'Board',
        description: BOARD_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(
            ' '
        ),
        default: Layout.Classic,
        options: BOARD_CHOICES,
        alwaysShow: true
    },
    {
        id: 'lineup',
        type: ConfigOptionType.List,
        name: 'Lineup',
        description: LINEUP_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(
            ' '
        ),
        default: Lineup.Row,
        options: LINEUP_CHOICES
    },
    {
        id: 'setup',
        type: ConfigOptionType.List,
        name: 'Kings start',
        description: SETUP_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(
            ' '
        ),
        default: Setup.Standard,
        options: SETUP_CHOICES
    },
    {
        id: 'firstPlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who plays the light pieces and moves first.',
        default: FirstPlayer.Random,
        options: [
            { name: 'Random', value: FirstPlayer.Random, description: 'Drawn by lot.' },
            {
                name: 'Game creator',
                value: FirstPlayer.Creator,
                description: 'The player who created the game moves first.'
            },
            {
                name: 'Opponent',
                value: FirstPlayer.Opponent,
                description: "The creator's opponent moves first."
            }
        ],
        alwaysShow: true
    }
]

export class KingsValleyConfigurator extends BaseConfigurator {
    schema = KingsValleyGameConfig
    options = KingsValleyGameConfigOptions
}

function choiceOf<T extends string>(
    values: Record<string, T>,
    value: unknown,
    fallback: T,
    what: string
): T {
    if (value === undefined) return fallback
    const choice = Object.values(values).find((known) => known === value)
    assertExists(choice, `Unknown ${what} ${String(value)}`)
    return choice
}

export function layoutFromConfig(config: GameConfig): Layout {
    return choiceOf(Layout, config.board, Layout.Classic, 'board')
}

export function setupFromConfig(config: GameConfig): Setup {
    return choiceOf(Setup, config.setup, Setup.Standard, 'setup')
}

// Only the hex board lines up in its corners.
export function lineupFromConfig(config: GameConfig): Lineup {
    if (layoutFromConfig(config) !== Layout.Hex) return Lineup.Row
    return choiceOf(Lineup, config.lineup, Lineup.Row, 'lineup')
}

export function firstPlayerFromConfig(config: GameConfig): FirstPlayer {
    return choiceOf(FirstPlayer, config.firstPlayer, FirstPlayer.Random, 'first player')
}
