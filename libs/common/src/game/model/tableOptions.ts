import type { GameConfigurator } from '../definition/gameConfigurator.js'
import { assert } from '../../util/assertions.js'
import {
    chosenListChoice,
    defaultGameConfig,
    isListConfigOption,
    normalizeGameConfig,
    type GameConfig,
    type GameConfigOptions,
    type ListChoice,
    type ListConfigOption
} from './gameConfig.js'

export type UnsuitedChoice = { optionId: string; name: string; playerCounts: number[] }

export type RequiredOption = { optionId: string; requiredBy: string }

export type TableOptions = {
    offered: GameConfigOptions
    config: GameConfig
    required: RequiredOption[]
    unsuited: UnsuitedChoice[]
}

/**
 * What a table for these Player counts can be set to. It may start with any of them, so an option
 * is offered when some count uses it, and a choice only when every count can play it.
 */
export function tableOptions(
    options: GameConfigOptions,
    picks: GameConfig,
    playerCounts: readonly number[]
): TableOptions {
    const suited = optionsFor(options, playerCounts)
    const unsuited = unsuitedChoices(options, picks, playerCounts)
    const standing = without(picks, [
        ...options.filter((option) => !suited.includes(option)).map(({ id }) => id),
        ...unsuited.map(({ optionId }) => optionId)
    ])
    const choices = chosenChoices(suited, standing)
    const excluded = choices.flatMap(({ excludes = [] }) => excludes)
    const suggested = choices.flatMap(({ suggests = [] }) => suggests)
    const required = choices.flatMap(({ name, requires = [] }) =>
        requires.map((optionId) => ({ optionId, requiredBy: name }))
    )
    return {
        offered: optionsInUse(options, standing, playerCounts).map((option) =>
            isListConfigOption(option) ? offeredList(option, playerCounts) : option
        ),
        config: {
            ...normalizeGameConfig(defaultGameConfig(options)),
            ...switchedOn(suggested),
            ...without(standing, excluded),
            ...switchedOn(required.map(({ optionId }) => optionId))
        },
        required,
        unsuited
    }
}

/** The options that change something at a table for these Player counts set to this config. */
export function optionsInUse(
    options: GameConfigOptions,
    config: GameConfig,
    playerCounts: readonly number[]
): GameConfigOptions {
    const suited = optionsFor(options, playerCounts)
    const excluded = chosenChoices(suited, config).flatMap(({ excludes = [] }) => excludes)
    return suited.filter(({ id }) => !excluded.includes(id))
}

/** The choices of a config that a table for these Player counts cannot be sure to play. */
export function unsuitedChoices(
    options: GameConfigOptions,
    config: GameConfig,
    playerCounts: readonly number[]
): UnsuitedChoice[] {
    return optionsFor(options, playerCounts)
        .filter(isListConfigOption)
        .flatMap(({ id, options: choices }) => {
            const choice = choices.find(({ value }) => value === config[id])
            return choice?.playerCounts && !suitsAll(choice, playerCounts)
                ? [{ optionId: id, name: choice.name, playerCounts: choice.playerCounts }]
                : []
        })
}

/** A stored config as the host's own picks: what its choices switched on would leave with them. */
export function hostPicks(
    config: GameConfig,
    configurator: Pick<GameConfigurator, 'options' | 'normalizeConfig'> | undefined
): GameConfig {
    const stored = normalizeGameConfig(config, configurator)
    const broughtOn = chosenChoices(configurator?.options ?? [], stored).flatMap(
        ({ requires = [], suggests = [] }) => [...requires, ...suggests]
    )
    return without(
        stored,
        broughtOn.filter((id) => stored[id] === true)
    )
}

function optionsFor(
    options: GameConfigOptions,
    playerCounts: readonly number[]
): GameConfigOptions {
    return options.filter((option) =>
        playerCounts.some((count) => option.playerCounts?.includes(count) ?? true)
    )
}

function offeredList(option: ListConfigOption, playerCounts: readonly number[]): ListConfigOption {
    const choices = option.options.filter((choice) => suitsAll(choice, playerCounts))
    assert(
        choices.some(({ value }) => value === option.default),
        `The default of ${option.id} must suit every Player count`
    )
    return { ...option, options: choices }
}

function chosenChoices(options: GameConfigOptions, config: GameConfig): ListChoice[] {
    return options
        .filter(isListConfigOption)
        .flatMap((option) => chosenListChoice(option, config[option.id]) ?? [])
}

function without(config: GameConfig, optionIds: readonly string[]): GameConfig {
    return Object.fromEntries(Object.entries(config).filter(([id]) => !optionIds.includes(id)))
}

function switchedOn(optionIds: readonly string[]): GameConfig {
    return Object.fromEntries(optionIds.map((id) => [id, true]))
}

function suitsAll(choice: ListChoice, playerCounts: readonly number[]): boolean {
    return playerCounts.every((count) => choice.playerCounts?.includes(count) ?? true)
}
