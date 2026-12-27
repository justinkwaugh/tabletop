import * as Type from 'typebox'
import {
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type ListConfigOption
} from '@tabletop/common'

export const NATION_BUILDING = 'nationBuilding'

const nationBuildingOption: BooleanConfigOption = {
    id: NATION_BUILDING,
    type: ConfigOptionType.Boolean,
    name: 'Nation Building',
    description:
        'Each successful Topple scores influence as victory points, and the game goes on until one empire is supreme twice running or the fourth Topple is resolved. There are no Favor cards. Recommended for two or three players.',
    default: false
}

export const KHYBER_KNIVES = 'khyberKnives'

export enum KhyberKnives {
    None = 'none',
    Wazirs = 'wazirs',
    Full = 'full'
}

const khyberKnivesOption: ListConfigOption = {
    id: KHYBER_KNIVES,
    type: ConfigOptionType.List,
    name: 'Khyber Knives',
    description: 'Adds cards from the expansion.',
    default: KhyberKnives.None,
    options: [
        { name: 'No', value: KhyberKnives.None, description: 'The base game.' },
        {
            name: 'Wazir cards',
            value: KhyberKnives.Wazirs,
            description:
                'The ruler of each region holds its Wazir, who can place units for rupees and also change the regime, travel or campaign.'
        },
        {
            name: 'All cards',
            value: KhyberKnives.Full,
            description:
                'The Wazirs and 54 more cards for the deck: Headlines, which happen when they are bought or slip off the market, and Capabilities, which add a star to a card or give you a power of your own. Always played with Nation Building.'
        }
    ]
}

export const BADAL_TOKENS_OPTION = 'badalTokens'

const badalOption: BooleanConfigOption = {
    id: BADAL_TOKENS_OPTION,
    type: ConfigOptionType.Boolean,
    name: 'Badal tokens',
    description:
        'A player who loses a cube or a tableau card in another player’s turn takes a revenge token, and can spend it to give a special action one more star.',
    default: false
}

export type PaxGameConfig = Type.Static<typeof PaxGameConfig>
export const PaxGameConfig = Type.Object({
    [NATION_BUILDING]: Type.Optional(Type.Boolean()),
    [KHYBER_KNIVES]: Type.Optional(Type.Enum(KhyberKnives)),
    [BADAL_TOKENS_OPTION]: Type.Optional(Type.Boolean())
})

export const PaxGameConfigOptions: GameConfigOptions = [
    nationBuildingOption,
    khyberKnivesOption,
    badalOption
]

export type Rules = {
    nationBuilding: boolean
    favors: boolean
    wazirs: boolean
    // All of Khyber Knives.
    expanded: boolean
    badal: boolean
}

export function rulesOf(config: GameConfig | undefined): Rules {
    const expanded = config?.[KHYBER_KNIVES] === KhyberKnives.Full
    // Rule J2.4: the whole expansion is played with Nation Building.
    const nationBuilding = expanded || config?.[NATION_BUILDING] === true
    const wazirs = expanded || config?.[KHYBER_KNIVES] === KhyberKnives.Wazirs
    const badal = config?.[BADAL_TOKENS_OPTION] === true
    return { nationBuilding, favors: !nationBuilding, wazirs, expanded, badal }
}
