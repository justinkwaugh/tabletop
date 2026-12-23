import * as Type from 'typebox'
import {
    assert,
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
// Where the amazons start (model/setups.ts places them). Kept here with the other options so
// the title's metadata, which the catalog loads, carries none of the board's rules.
export enum Setup {
    Default = 'Default',
    Cross = 'Cross',
    Scrambled = 'Scrambled'
}

export enum Opening {
    PieRule = 'PieRule',
    NoFirstShot = 'NoFirstShot',
    Unbalanced = 'Unbalanced'
}

export enum WhitePlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export type AmazonsGameConfig = Type.Static<typeof AmazonsGameConfig>
export const AmazonsGameConfig = Type.Object({
    setup: Type.Optional(Type.Enum(Setup)),
    opening: Type.Optional(Type.Enum(Opening)),
    whitePlayer: Type.Optional(Type.Enum(WhitePlayer)),
    endWhenSealed: Type.Optional(Type.Boolean())
})

const SETUP_CHOICES = [
    {
        name: 'Default',
        value: Setup.Default,
        description:
            "Each side's amazons start on its own half of the board: White on D1, G1, A4 and J4, Black on A7, J7, D10 and G10."
    },
    {
        name: 'Cross',
        value: Setup.Cross,
        description:
            'Amazons of one colour face each other across the board: White on A4, J4, A7 and J7, Black on D1, G1, D10 and G10.'
    },
    {
        name: 'Scrambled',
        value: Setup.Scrambled,
        description:
            'The colours alternate around the board: White on D1, J4, A7 and G10, Black on G1, A4, J7 and D10.'
    }
]

const OPENING_CHOICES = [
    {
        name: 'Pie rule',
        value: Opening.PieRule,
        description:
            "After White's first turn, Black may take it over: the players trade colours and the new Black moves next."
    },
    {
        name: 'No first shot',
        value: Opening.NoFirstShot,
        description: 'White moves an amazon on the first turn but shoots no arrow.'
    },
    {
        name: 'None',
        value: Opening.Unbalanced,
        description: 'White moves and shoots first, with nothing to make up for it.'
    }
]

export const AmazonsGameConfigOptions: GameConfigOptions = [
    {
        id: 'setup',
        type: ConfigOptionType.List,
        name: 'Setup',
        description: SETUP_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(
            ' '
        ),
        default: Setup.Default,
        options: SETUP_CHOICES,
        alwaysShow: true
    },
    {
        id: 'opening',
        type: ConfigOptionType.List,
        name: 'First move',
        description: OPENING_CHOICES.map((choice) => `${choice.name}: ${choice.description}`).join(
            ' '
        ),
        default: Opening.PieRule,
        options: OPENING_CHOICES,
        alwaysShow: true
    },
    {
        id: 'whitePlayer',
        type: ConfigOptionType.List,
        name: 'White',
        // A tournament table seats its players, and seat one plays White whatever this says.
        seatedValue: 'Seat one',
        description: 'Who plays White and moves first.',
        default: WhitePlayer.Random,
        options: [
            { name: 'Random', value: WhitePlayer.Random, description: 'White is drawn by lot.' },
            {
                name: 'Game creator',
                value: WhitePlayer.Creator,
                description: 'The player who created the game plays White.'
            },
            {
                name: 'Opponent',
                value: WhitePlayer.Opponent,
                description: "The creator's opponent plays White."
            }
        ],
        alwaysShow: true
    },
    {
        id: 'endWhenSealed',
        type: ConfigOptionType.Boolean,
        name: 'End when sealed off',
        description:
            "End the game once no region of the board holds both sides' amazons. The side with more empty squares to itself wins; on a tie, the player who just moved wins, as the other would run out first.",
        default: false
    }
]

export class AmazonsConfigurator extends BaseConfigurator {
    schema = AmazonsGameConfig
    options = AmazonsGameConfigOptions
}

export function setupFromConfig(config: GameConfig): Setup {
    if (config.setup === undefined) return Setup.Default
    const setup = Object.values(Setup).find((known) => known === config.setup)
    assertExists(setup, `Unknown setup ${String(config.setup)}`)
    return setup
}

export function openingFromConfig(config: GameConfig): Opening {
    if (config.opening === undefined) return Opening.PieRule
    const opening = Object.values(Opening).find((known) => known === config.opening)
    assertExists(opening, `Unknown first move ${String(config.opening)}`)
    return opening
}

export function whitePlayerFromConfig(config: GameConfig): WhitePlayer {
    if (config.whitePlayer === undefined) return WhitePlayer.Random
    const choice = Object.values(WhitePlayer).find((known) => known === config.whitePlayer)
    assertExists(choice, `Unknown choice of White ${String(config.whitePlayer)}`)
    return choice
}

export function endWhenSealedFromConfig(config: GameConfig): boolean {
    if (config.endWhenSealed === undefined) return false
    assert(
        typeof config.endWhenSealed === 'boolean',
        `Unknown end-when-sealed setting ${String(config.endWhenSealed)}`
    )
    return config.endWhenSealed
}
