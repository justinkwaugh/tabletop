import { BaseConfigurator, type GameConfigurator } from '@tabletop/common'
import { ZimbabweGameConfig, ZimbabweGameConfigOptions } from './gameConfig.js'

export class ZimbabweConfigurator
    extends BaseConfigurator<ZimbabweGameConfig>
    implements GameConfigurator<ZimbabweGameConfig>
{
    schema = ZimbabweGameConfig
    options = ZimbabweGameConfigOptions
}
