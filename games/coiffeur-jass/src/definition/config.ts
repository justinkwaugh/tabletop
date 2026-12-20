import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import { Suit } from '../components/cards.js'
import { Contract, FullContracts, shortContracts } from '../components/contracts.js'

export const PlayerCount = 3

// The full game plays all ten contracts; a short game plays one suit contract, chosen at set-up,
// and drops the other three.
export enum GameLength {
    Full = 'full',
    ShortAcorns = 'short-acorns',
    ShortShields = 'short-shields',
    ShortRoses = 'short-roses',
    ShortBells = 'short-bells'
}

// How a row is settled when players tie for its highest or lowest score.
export enum TieBreak {
    // Pagat: by cutting cards.
    Random = 'random',
    // Among the tied players, the one with more points over their other contracts takes the sticks,
    // and the one with fewer takes the potatoes; a tie there too falls back to the cut.
    OtherContracts = 'otherContracts'
}

export const TieBreakSchema = Type.Enum(TieBreak)

export type CoiffeurJassGameConfig = Type.Static<typeof CoiffeurJassGameConfig>
export const CoiffeurJassGameConfig = Type.Object({
    length: Type.Enum(GameLength),
    tieBreak: TieBreakSchema
})

export const CoiffeurJassGameConfigOptions: GameConfigOptions = [
    {
        id: 'length',
        type: ConfigOptionType.List,
        name: 'Length',
        description: 'Which contracts each player plays',
        default: GameLength.Full,
        options: [
            {
                name: 'Full game (30 deals)',
                value: GameLength.Full,
                description: 'All four suits, Obenabe, Undenufe, Slalom, Gustav and two Jokers'
            },
            { name: 'Short game, acorns/clubs trumps (21 deals)', value: GameLength.ShortAcorns },
            {
                name: 'Short game, shields/spades trumps (21 deals)',
                value: GameLength.ShortShields
            },
            { name: 'Short game, roses/hearts trumps (21 deals)', value: GameLength.ShortRoses },
            { name: 'Short game, bells/diamonds trumps (21 deals)', value: GameLength.ShortBells }
        ],
        alwaysShow: true
    },
    {
        id: 'tieBreak',
        type: ConfigOptionType.List,
        name: 'Tied rows',
        description: 'Who takes the sticks or potatoes when a row’s scores tie',
        default: TieBreak.Random,
        options: [
            {
                name: 'Cut for it (Pagat)',
                value: TieBreak.Random,
                description:
                    'The tied players cut cards as soon as the row is complete (Ace high, 6 low; the same rank cuts again). The higher cut wins a tie for highest, the lower cut loses a tie for lowest; the other tied player takes nothing'
            },
            {
                name: 'Points from other contracts',
                value: TieBreak.OtherContracts,
                description:
                    'Settled after the last deal. In a tie for highest, the higher sum of the other contracts takes the sticks; in a tie for lowest, the lower sum takes the potatoes; the other tied player takes nothing. Equal sums cut cards'
            }
        ],
        alwaysShow: true
    }
]

const ShortTrumps: Readonly<Record<Exclude<GameLength, GameLength.Full>, Suit>> = {
    [GameLength.ShortAcorns]: Suit.Acorns,
    [GameLength.ShortShields]: Suit.Shields,
    [GameLength.ShortRoses]: Suit.Roses,
    [GameLength.ShortBells]: Suit.Bells
}

export function gameLength(config: GameConfig | undefined): GameLength {
    return Object.values(GameLength).find((value) => value === config?.length) ?? GameLength.Full
}

export function tieBreak(config: GameConfig | undefined): TieBreak {
    return Object.values(TieBreak).find((value) => value === config?.tieBreak) ?? TieBreak.Random
}

export function contractsFor(length: GameLength): Contract[] {
    return length === GameLength.Full ? [...FullContracts] : shortContracts(ShortTrumps[length])
}

export class CoiffeurJassConfigurator extends BaseConfigurator {
    schema = CoiffeurJassGameConfig
    options = CoiffeurJassGameConfigOptions
}
