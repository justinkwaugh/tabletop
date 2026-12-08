import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type GameConfigurator
} from '@tabletop/common'

const standardDeploymentOption: BooleanConfigOption = {
    id: 'standardDeployment',
    type: ConfigOptionType.Boolean,
    name: 'Standard Deployment',
    description:
        'Start with the scholars already placed as the rulebook shows, instead of each player placing their seven.',
    default: false
}

export type BridgesGameConfig = Type.Static<typeof BridgesGameConfig>
export const BridgesGameConfig = Type.Object({
    standardDeployment: Type.Optional(Type.Boolean({ default: standardDeploymentOption.default }))
})

export class BridgesConfigurator
    extends BaseConfigurator<BridgesGameConfig>
    implements GameConfigurator<BridgesGameConfig>
{
    schema = BridgesGameConfig
    options: GameConfigOptions = [standardDeploymentOption]
}

export function usesStandardDeployment(config: GameConfig): boolean {
    return config.standardDeployment === true
}
