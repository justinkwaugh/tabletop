import type * as Type from 'typebox'
import * as Value from 'typebox/value'
import {
    chosenListChoice,
    isListConfigOption,
    type GameConfig,
    type GameConfigOptions
} from '../model/gameConfig.js'

export interface GameConfigNormalizer<C extends GameConfig = GameConfig> {
    // Receives null-stripped stored values and returns canonical config; pure and idempotent.
    normalizeConfig(config: GameConfig): C
}

export interface GameConfigurator<C extends GameConfig = GameConfig> extends Partial<
    GameConfigNormalizer<C>
> {
    schema: Type.TSchema
    options: GameConfigOptions

    validateConfig(config: GameConfig): void
    // Changes the host's picks; an option they left alone is absent.
    updateConfig(
        config: GameConfig,
        update: { id: string; value: string | boolean | number | null }
    ): void
    isOptionDisabled?(config: GameConfig, optionId: string): boolean
}

export abstract class BaseConfigurator<
    C extends GameConfig = GameConfig
> implements GameConfigurator<C> {
    abstract schema: Type.TSchema
    abstract options: GameConfigOptions

    validateConfig(config: GameConfig): void {
        if (!Value.Check(this.schema, config)) {
            throw Error(JSON.stringify(Value.Errors(this.schema, config)))
        }
    }

    updateConfig(
        config: GameConfig,
        update: { id: string; value: string | boolean | number | null }
    ): void {
        config[update.id] = update.value
        const list = this.options.filter(isListConfigOption).find(({ id }) => id === update.id)
        const suggested = (list && chosenListChoice(list, update.value)?.suggests) ?? []
        for (const id of suggested.filter((id) => config[id] === false)) delete config[id]
    }
}
