import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'
import * as Type from 'typebox'

export const PlayerCount = 4

// How many times the deal goes around the table; everyone deals equally often.
export enum TimesAround {
    Two = '2',
    Three = '3',
    Four = '4',
    Five = '5',
    Six = '6'
}

export const DefaultTimesAround = TimesAround.Five

// Each compulsory solo is a hand beyond the times around.
export function dealsFor(timesAround: TimesAround, compulsorySolo = false): number {
    return (Number(timesAround) + (compulsorySolo ? 1 : 0)) * PlayerCount
}

const compulsorySoloOption: BooleanConfigOption = {
    id: 'compulsorySolo',
    type: ConfigOptionType.Boolean,
    name: 'Compulsory solos',
    description: 'Everyone must play one solo in the game, which adds four hands.',
    default: true
}

const secondDulleOption: BooleanConfigOption = {
    id: 'secondDulleWins',
    type: ConfigOptionType.Boolean,
    name: 'Second Dulle wins',
    description:
        'The second 10 of Hearts in a trick beats the first, except in the last trick. Off: the first always wins.',
    default: true
}

const withoutNinesOption: BooleanConfigOption = {
    id: 'withoutNines',
    type: ConfigOptionType.Boolean,
    name: 'Without nines',
    description: 'Play with 40 cards, 10 each.',
    default: false
}

const armutOption: BooleanConfigOption = {
    id: 'armut',
    type: ConfigOptionType.Boolean,
    name: 'Armut',
    description:
        'A player with three trumps or fewer may pass them on; whoever takes them partners them.',
    default: true
}

const fiveNinesOption: BooleanConfigOption = {
    id: 'fiveNinesRedeal',
    type: ConfigOptionType.Boolean,
    name: 'Five nines',
    description: 'A hand with five nines or more is dealt again. Not without nines.',
    default: true
}

const forcedAnnouncementOption: BooleanConfigOption = {
    id: 'forcedAnnouncement',
    type: ConfigOptionType.Boolean,
    name: 'Forced announcement',
    description: 'Whoever wins a first trick worth 30 or more announces for their side.',
    default: false
}

const schweineOption: BooleanConfigOption = {
    id: 'schweine',
    type: ConfigOptionType.Boolean,
    name: 'Schweinchen',
    description: 'Both Aces of Diamonds in one hand rank above the Dullen.',
    default: false
}

const hyperschweineOption: BooleanConfigOption = {
    id: 'hyperschweine',
    type: ConfigOptionType.Boolean,
    name: 'Hyperschweinchen',
    description:
        'Both Nines of Diamonds in one hand (Kings without nines) rank above the Schweinchen. Needs Schweinchen.',
    default: false
}

export type DoppelkopfGameConfig = Type.Static<typeof DoppelkopfGameConfig>
export const DoppelkopfGameConfig = Type.Object({
    timesAround: Type.Enum(TimesAround),
    compulsorySolo: Type.Boolean({ default: compulsorySoloOption.default }),
    secondDulleWins: Type.Boolean({ default: secondDulleOption.default }),
    withoutNines: Type.Boolean({ default: withoutNinesOption.default }),
    armut: Type.Boolean({ default: armutOption.default }),
    fiveNinesRedeal: Type.Boolean({ default: fiveNinesOption.default }),
    forcedAnnouncement: Type.Boolean({ default: forcedAnnouncementOption.default }),
    schweine: Type.Boolean({ default: schweineOption.default }),
    hyperschweine: Type.Boolean({ default: hyperschweineOption.default })
})

export const DoppelkopfGameConfigOptions: GameConfigOptions = [
    {
        id: 'timesAround',
        type: ConfigOptionType.List,
        name: 'Length',
        description: 'How many times the deal goes around the table',
        default: DefaultTimesAround,
        options: Object.values(TimesAround).map((value) => ({
            name: `${value} times around (${dealsFor(value)} hands)`,
            value
        })),
        alwaysShow: true
    },
    compulsorySoloOption,
    secondDulleOption,
    withoutNinesOption,
    armutOption,
    fiveNinesOption,
    forcedAnnouncementOption,
    schweineOption,
    hyperschweineOption
]

// The house rules a game is played by, fixed when it starts.
export type Variants = Type.Static<typeof Variants>
export const Variants = Type.Object({
    compulsorySolo: Type.Boolean(),
    secondDulleWins: Type.Boolean(),
    withoutNines: Type.Boolean(),
    armut: Type.Boolean(),
    fiveNinesRedeal: Type.Boolean(),
    forcedAnnouncement: Type.Boolean(),
    schweine: Type.Boolean(),
    hyperschweine: Type.Boolean()
})

export function timesAroundOf(config: GameConfig | undefined): TimesAround {
    return (
        Object.values(TimesAround).find((value) => value === config?.timesAround) ??
        DefaultTimesAround
    )
}

export function variantsOf(config: GameConfig | undefined): Variants {
    return {
        compulsorySolo: config?.compulsorySolo !== false,
        secondDulleWins: config?.secondDulleWins !== false,
        withoutNines: config?.withoutNines === true,
        armut: config?.armut !== false,
        fiveNinesRedeal: config?.fiveNinesRedeal !== false && config?.withoutNines !== true,
        forcedAnnouncement: config?.forcedAnnouncement === true,
        schweine: config?.schweine === true,
        hyperschweine: config?.schweine === true && config?.hyperschweine === true
    }
}

export class DoppelkopfConfigurator extends BaseConfigurator {
    schema = DoppelkopfGameConfig
    options = DoppelkopfGameConfigOptions
}
