import { BaseConfigurator, type GameConfig, type GameConfigurator } from '@tabletop/common'
import {
    FoodChainGameConfig,
    FoodChainGameConfigOptions,
    MODULES,
    chooseOption,
    moduleProblem
} from './gameConfig.js'

export class FoodChainConfigurator
    extends BaseConfigurator<FoodChainGameConfig>
    implements GameConfigurator<FoodChainGameConfig>
{
    schema = FoodChainGameConfig
    options = FoodChainGameConfigOptions

    override updateConfig(config: GameConfig, update: { id: string; value: GameConfig[string] }) {
        chooseOption(config, update)
    }

    isOptionDisabled(config: GameConfig, optionId: string): boolean {
        const module = MODULES.find((candidate) => candidate === optionId)
        return module !== undefined && moduleProblem(config, module) !== undefined
    }
}
