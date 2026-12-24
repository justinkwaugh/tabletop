import * as Type from 'typebox'
import {
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions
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

export type PaxGameConfig = Type.Static<typeof PaxGameConfig>
export const PaxGameConfig = Type.Object({
    [NATION_BUILDING]: Type.Optional(Type.Boolean())
})

export const PaxGameConfigOptions: GameConfigOptions = [nationBuildingOption]

export type Rules = {
    nationBuilding: boolean
    favors: boolean
}

export function rulesOf(config: GameConfig | undefined): Rules {
    const nationBuilding = config?.[NATION_BUILDING] === true
    return { nationBuilding, favors: !nationBuilding }
}
