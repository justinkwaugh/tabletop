import { BaseConfigurator, assert, type GameConfig, type GameConfigurator } from '@tabletop/common'
import { LwGameConfig, LwGameConfigOptions, StartingCash, type LwSetup } from './gameConfig.js'

// Stored configurations take the current names: Buy and Ship was stored as lucasOrder before it
// was renamed. A missing option takes its default; a value no option allows is rejected.
export function normalizeLwConfig(config: GameConfig): LwSetup {
    const { lucasOrder, ...current } = config
    const startingCash = current.startingCash ?? StartingCash.Standard
    assert(isStartingCash(startingCash), 'Starting cash must be a known scheme')
    assert(
        lucasOrder === undefined || typeof lucasOrder === 'boolean',
        'Buy and Ship must be on or off'
    )
    const buyAndShip = current.buyAndShip ?? lucasOrder ?? false
    assert(typeof buyAndShip === 'boolean', 'Buy and Ship must be on or off')
    return { ...current, startingCash, buyAndShip }
}

function isStartingCash(value: unknown): value is StartingCash {
    return Object.values<unknown>(StartingCash).includes(value)
}

export class LwConfigurator extends BaseConfigurator<LwSetup> implements GameConfigurator<LwSetup> {
    normalizeConfig = normalizeLwConfig
    schema = LwGameConfig
    options = LwGameConfigOptions
}
