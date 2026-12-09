import * as Type from 'typebox'
import {
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { BOARD_SIZES, type BoardSize } from '../model/geometry.js'
import { PIECE_SETS } from '../model/pieces.js'

export enum FirstPlayer {
    Random = 'Random',
    Creator = 'Creator',
    Opponent = 'Opponent'
}

export const DEFAULT_SIZE: BoardSize = 6
// The US Tak Association's tournament komi; the choices run 0 to 4 in halves, as Playtak's do.
export const DEFAULT_KOMI = 2
export const KOMI_CHOICES = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4] as const

export type TakGameConfig = Type.Static<typeof TakGameConfig>
export const TakGameConfig = Type.Object({
    size: Type.Optional(Type.String()),
    komi: Type.Optional(Type.String()),
    whitePlayer: Type.Optional(Type.Enum(FirstPlayer)),
    takWarning: Type.Optional(Type.Boolean())
})

function sizeDescription(size: BoardSize): string {
    const set = PIECE_SETS[size]
    const capstones = set.capstones === 1 ? '1 capstone' : `${set.capstones} capstones`
    return `${set.stones} stones and ${capstones} each; carry up to ${size}.`
}

function komiDescription(komi: number): string {
    if (komi === 0) return 'No komi: the flat count decides, and a tie is a draw.'
    const tie = Number.isInteger(komi) ? ' A tie after komi is a draw.' : ''
    return `Black, who moves second, adds ${komi} to their flat count.${tie}`
}

export const TakGameConfigOptions: GameConfigOptions = [
    {
        id: 'size',
        type: ConfigOptionType.List,
        name: 'Board',
        // Older site forms show only this, so it describes every size.
        description: BOARD_SIZES.map((size) => `${size}×${size}: ${sizeDescription(size)}`).join(
            ' '
        ),
        default: String(DEFAULT_SIZE),
        options: BOARD_SIZES.map((size) => ({
            name: `${size}×${size}`,
            value: String(size),
            description: sizeDescription(size)
        })),
        alwaysShow: true
    },
    {
        id: 'komi',
        type: ConfigOptionType.List,
        name: 'Komi',
        description:
            'Points added to Black’s flat count when the game ends without a road. Tournaments use 2.',
        default: String(DEFAULT_KOMI),
        options: KOMI_CHOICES.map((komi) => ({
            name: String(komi),
            value: String(komi),
            description: komiDescription(komi)
        })),
        alwaysShow: true
    },
    {
        id: 'whitePlayer',
        type: ConfigOptionType.List,
        name: 'First player',
        description: 'Who plays White and goes first.',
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
    },
    {
        id: 'takWarning',
        type: ConfigOptionType.Boolean,
        name: 'Tak warning',
        description:
            'Say “Tak!” when the player to move faces a road their opponent could finish next move.',
        default: false,
        alwaysShow: true
    }
]

export class TakConfigurator extends BaseConfigurator {
    schema = TakGameConfig
    options = TakGameConfigOptions
}

export function sizeFromConfig(config: GameConfig): BoardSize {
    if (config.size === undefined) return DEFAULT_SIZE
    const size = BOARD_SIZES.find((known) => String(known) === config.size)
    assertExists(size, `Unknown Tak board size ${String(config.size)}`)
    return size
}

export function komiFromConfig(config: GameConfig): number {
    if (config.komi === undefined) return DEFAULT_KOMI
    const komi = KOMI_CHOICES.find((known) => String(known) === config.komi)
    assertExists(komi, `Unknown komi ${String(config.komi)}`)
    return komi
}

export function firstPlayerFromConfig(config: GameConfig): FirstPlayer {
    if (config.whitePlayer === undefined) return FirstPlayer.Random
    const choice = Object.values(FirstPlayer).find((known) => known === config.whitePlayer)
    assertExists(choice, `Unknown choice of first player ${String(config.whitePlayer)}`)
    return choice
}

// Whether the table calls "Tak" when a player faces a road one move away.
export function takWarningFromConfig(config: GameConfig): boolean {
    return config.takWarning === true
}
