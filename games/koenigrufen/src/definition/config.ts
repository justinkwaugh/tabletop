import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'

export const PlayerCount = 4

// How many times the deal goes around the table; everyone deals equally often.
export enum TimesAround {
    Two = '2',
    Three = '3',
    Four = '4',
    Five = '5'
}

// A house rule: in Trischaken the winners of the first six tricks each take the next talon card,
// shown to everyone, instead of the last trick's winner taking the whole talon.
const trischakenTalonByTrickOption: BooleanConfigOption = {
    id: 'trischakenTalonByTrick',
    type: ConfigOptionType.Boolean,
    name: 'Trischaken: talon by trick',
    description:
        'Winners of the first 6 tricks each reveal and take 1 talon card. Off: the last trick’s winner takes all 6.',
    default: false
}

// House rules on the Trull (all off by default). The Emperor Trick: when Sküs, Mond and Pagat fall
// in one trick, the Pagat takes it. Mondfang and Sküsfang are silent-only bonuses for capturing an
// opponent's Mond with the Sküs, and an opponent's Sküs; the Sküs can only be captured in an
// Emperor Trick, so Sküsfang needs it.
const emperorTrickOption: BooleanConfigOption = {
    id: 'emperorTrick',
    type: ConfigOptionType.Boolean,
    name: 'Emperor Trick',
    description: 'If Sküs, Mond and Pagat fall in one trick, the Pagat wins it.',
    default: false
}

const mondfangOption: BooleanConfigOption = {
    id: 'mondfang',
    type: ConfigOptionType.Boolean,
    name: 'Mondfang',
    description: '1 point, silent, for capturing an opponent’s Mond (XXI) with the Sküs.',
    default: false
}

const skusfangOption: BooleanConfigOption = {
    id: 'skusfang',
    type: ConfigOptionType.Boolean,
    name: 'Sküsfang',
    description: '2 points, silent, for capturing an opponent’s Sküs. Needs the Emperor Trick.',
    default: false
}

export type KoenigrufenGameConfig = Type.Static<typeof KoenigrufenGameConfig>
export const KoenigrufenGameConfig = Type.Object({
    timesAround: Type.Enum(TimesAround),
    // Absent in games created before the option existed, which play the standard rule.
    trischakenTalonByTrick: Type.Optional(
        Type.Boolean({ default: trischakenTalonByTrickOption.default })
    ),
    emperorTrick: Type.Optional(Type.Boolean({ default: emperorTrickOption.default })),
    mondfang: Type.Optional(Type.Boolean({ default: mondfangOption.default })),
    skusfang: Type.Optional(Type.Boolean({ default: skusfangOption.default }))
})

export const KoenigrufenGameConfigOptions: GameConfigOptions = [
    {
        id: 'timesAround',
        type: ConfigOptionType.List,
        name: 'Length',
        description: 'How many times the deal goes around the table',
        default: TimesAround.Three,
        options: [
            { name: '2 times around (8 deals)', value: TimesAround.Two },
            { name: '3 times around (12 deals)', value: TimesAround.Three },
            { name: '4 times around (16 deals)', value: TimesAround.Four },
            { name: '5 times around (20 deals)', value: TimesAround.Five }
        ],
        alwaysShow: true
    },
    trischakenTalonByTrickOption,
    emperorTrickOption,
    mondfangOption,
    skusfangOption
]

export function trischakenTalonByTrick(config: GameConfig | undefined): boolean {
    return config?.trischakenTalonByTrick === true
}

export type TrullRules = {
    readonly emperorTrick: boolean
    readonly mondfang: boolean
    readonly skusfang: boolean
}

export const NoTrullRules: TrullRules = { emperorTrick: false, mondfang: false, skusfang: false }

// The table's Trull house rules; Sküsfang counts only beside the Emperor Trick.
export function trullRules(config: GameConfig | undefined): TrullRules {
    const emperorTrick = config?.emperorTrick === true
    return {
        emperorTrick,
        mondfang: config?.mondfang === true,
        skusfang: emperorTrick && config?.skusfang === true
    }
}

export function dealsFor(timesAround: TimesAround): number {
    return Number(timesAround) * PlayerCount
}

export class KoenigrufenConfigurator extends BaseConfigurator {
    schema = KoenigrufenGameConfig
    options = KoenigrufenGameConfigOptions

    // Sküsfang needs the Emperor Trick: switching that off switches Sküsfang off too.
    override updateConfig(
        config: GameConfig,
        update: { id: string; value: string | boolean | number | null }
    ): void {
        super.updateConfig(config, update)
        if (update.id === emperorTrickOption.id && update.value !== true) {
            config[skusfangOption.id] = false
        }
    }

    isOptionDisabled(config: GameConfig, optionId: string): boolean {
        return optionId === skusfangOption.id && config[emperorTrickOption.id] !== true
    }
}
