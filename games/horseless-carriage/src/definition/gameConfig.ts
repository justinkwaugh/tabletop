import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator
} from '@tabletop/common'

const INTRODUCTORY = 'introductory'

const introductoryOption: BooleanConfigOption = {
    id: INTRODUCTORY,
    type: ConfigOptionType.Boolean,
    name: 'Introductory game',
    description:
        'Leaves out sports cars and trucks, as the rulebook recommends for a first game. Every mainline makes normal cars.',
    default: false
}

export type HorselessGameConfig = Type.Static<typeof HorselessGameConfig>
export const HorselessGameConfig = Type.Object({
    [INTRODUCTORY]: Type.Optional(Type.Boolean())
})

export class HorselessConfigurator
    extends BaseConfigurator<HorselessGameConfig>
    implements GameConfigurator<HorselessGameConfig>
{
    schema = HorselessGameConfig
    options: GameConfigOptions = [introductoryOption]
}

export function isIntroductory(config: GameConfig | undefined): boolean {
    return config?.[INTRODUCTORY] === true
}
