import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'

export const PlayerCount = 3

// Deals come in multiples of three, so everyone deals equally. Twelve is a tournament game.
export enum Deals {
    Short = '6',
    Normal = '9',
    Long = '12'
}

export type ViraGameConfig = Type.Static<typeof ViraGameConfig>
export const ViraGameConfig = Type.Object({
    deals: Type.Enum(Deals),
    tringel: Type.Optional(Type.Boolean())
})

// Gallardo: the Sydgöken tournaments forbid tringel 9; many smaller, regional ones include it.
const tringelOption: BooleanConfigOption = {
    id: 'tringel',
    type: ConfigOptionType.Boolean,
    name: 'Tringel 9',
    description:
        'Offer tringel 9, the bid with the biggest swings. Some tournaments leave it out, but many smaller ones include it.',
    default: true
}

export const ViraGameConfigOptions: GameConfigOptions = [
    {
        id: 'deals',
        type: ConfigOptionType.List,
        name: 'Length',
        description: 'Deals, in multiples of three so that everyone deals equally',
        default: Deals.Normal,
        options: [
            { name: 'Short (6 deals)', value: Deals.Short },
            { name: 'Normal (9 deals)', value: Deals.Normal },
            { name: 'Long (12 deals, as in a tournament)', value: Deals.Long }
        ],
        alwaysShow: true
    },
    tringelOption
]

export function dealsFor(config: GameConfig | undefined): number {
    const deals = Object.values(Deals).find((value) => value === config?.deals) ?? Deals.Normal
    return Number(deals)
}

export function tringelFor(config: GameConfig | undefined): boolean {
    return config?.tringel !== false
}

export class ViraConfigurator extends BaseConfigurator {
    schema = ViraGameConfig
    options = ViraGameConfigOptions
}
