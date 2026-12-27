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
        'Played without famine and pollution, as the rulebook advises for your first games.',
    default: false
}

export type AntiquityGameConfig = Type.Static<typeof AntiquityGameConfig>
export const AntiquityGameConfig = Type.Object({
    [INTRODUCTORY]: Type.Optional(Type.Boolean())
})

export class AntiquityConfigurator
    extends BaseConfigurator<AntiquityGameConfig>
    implements GameConfigurator<AntiquityGameConfig>
{
    schema = AntiquityGameConfig
    options: GameConfigOptions = [introductoryOption]
}

export function isIntroductory(config: GameConfig | undefined): boolean {
    return config?.[INTRODUCTORY] === true
}
