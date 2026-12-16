import { BaseConfigurator, type GameConfigurator } from '@tabletop/common'
import { FoodChainGameConfig, FoodChainGameConfigOptions } from './gameConfig.js'

export class FoodChainConfigurator
    extends BaseConfigurator<FoodChainGameConfig>
    implements GameConfigurator<FoodChainGameConfig>
{
    schema = FoodChainGameConfig
    options = FoodChainGameConfigOptions
}
