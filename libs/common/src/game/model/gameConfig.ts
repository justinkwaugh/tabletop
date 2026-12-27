import * as Type from 'typebox'
import type { GameConfigNormalizer } from '../definition/gameConfigurator.js'

export enum ConfigOptionType {
    Boolean = 'Boolean',
    List = 'List',
    StringInput = 'StringInput',
    NumberInput = 'NumberInput'
}

// The Player counts an option or a choice is for; one without them is for every count.
const SuitedPlayerCounts = Type.Optional(Type.Array(Type.Integer({ minimum: 1 })))

const OptionIds = Type.Optional(Type.Array(Type.String()))

export type BaseConfigOption = Type.Static<typeof BaseConfigOption>
export const BaseConfigOption = Type.Object({
    id: Type.String(),
    type: Type.Enum(ConfigOptionType),
    name: Type.String(),
    description: Type.String(),
    alwaysShow: Type.Optional(Type.Boolean()),
    // Shown in place of the option at a table whose seats are assigned, where the seat decides it.
    seatedValue: Type.Optional(Type.String()),
    playerCounts: SuitedPlayerCounts
})

export type BooleanConfigOption = Type.Static<typeof BooleanConfigOption>
export const BooleanConfigOption = Type.Object({
    ...BaseConfigOption.properties,
    type: Type.Literal(ConfigOptionType.Boolean),
    default: Type.Boolean()
})

export type ListChoice = Type.Static<typeof ListChoice>
export const ListChoice = Type.Object({
    name: Type.String(),
    value: Type.String(),
    description: Type.Optional(Type.String()),
    playerCounts: SuitedPlayerCounts,
    // Yes/No options that are on with this choice; the host may switch a suggested one off.
    requires: OptionIds,
    suggests: OptionIds,
    // Options that change nothing with this choice.
    excludes: OptionIds
})

export type ListConfigOption = Type.Static<typeof ListConfigOption>
export const ListConfigOption = Type.Object({
    ...BaseConfigOption.properties,
    type: Type.Literal(ConfigOptionType.List),
    default: Type.String(),
    options: Type.Array(ListChoice)
})

export type InputConfigOption = Type.Static<typeof InputConfigOption>
export const InputConfigOption = Type.Object({
    ...BaseConfigOption.properties,
    placeholder: Type.Optional(Type.String())
})

export type StringInputConfigOption = Type.Static<typeof StringInputConfigOption>
export const StringInputConfigOption = Type.Object({
    ...InputConfigOption.properties,
    type: Type.Literal(ConfigOptionType.StringInput),
    value: Type.Optional(Type.String()),
    default: Type.Optional(Type.String())
})

export type NumberInputConfigOption = Type.Static<typeof NumberInputConfigOption>
export const NumberInputConfigOption = Type.Object({
    ...InputConfigOption.properties,
    type: Type.Literal(ConfigOptionType.NumberInput),
    value: Type.Optional(Type.Number()),
    default: Type.Optional(Type.Number())
})

export type ConfigOption = Type.Static<typeof ConfigOption>
export const ConfigOption = Type.Union([
    BooleanConfigOption,
    ListConfigOption,
    StringInputConfigOption,
    NumberInputConfigOption
])

export function isListConfigOption(option: ConfigOption): option is ListConfigOption {
    return option.type === ConfigOptionType.List
}

export function chosenListChoice(
    option: ListConfigOption,
    value: GameConfig[string] | undefined
): ListChoice | undefined {
    return option.options.find((choice) => choice.value === (value ?? option.default))
}

export function listOptionDescription(
    option: ListConfigOption,
    value: GameConfig[string] | undefined
): string {
    return chosenListChoice(option, value)?.description ?? option.description
}

export function isBooleanConfigOption(option: ConfigOption): option is BooleanConfigOption {
    return option.type === ConfigOptionType.Boolean
}

export function isStringInputConfigOption(option: ConfigOption): option is StringInputConfigOption {
    return option.type === ConfigOptionType.StringInput
}

export function isNumberInputConfigOption(option: ConfigOption): option is NumberInputConfigOption {
    return option.type === ConfigOptionType.NumberInput
}

export type GameConfigOptions = Type.Static<typeof GameConfigOptions>
export const GameConfigOptions = Type.Array(ConfigOption)

export type GameConfig = Type.Static<typeof GameConfig>
export const GameConfig = Type.Record(
    Type.String(),
    Type.Union([Type.Boolean(), Type.String(), Type.Number(), Type.Null()])
)

export function defaultGameConfig(options: GameConfigOptions): GameConfig {
    return Object.fromEntries(options.map((option) => [option.id, option.default ?? null]))
}

export function normalizeGameConfig<C extends GameConfig>(
    config: GameConfig,
    normalizer: GameConfigNormalizer<C>
): C
export function normalizeGameConfig(
    config: GameConfig,
    normalizer?: Partial<GameConfigNormalizer>
): GameConfig
export function normalizeGameConfig(
    config: GameConfig,
    normalizer?: Partial<GameConfigNormalizer>
): GameConfig {
    const values = Object.fromEntries(Object.entries(config).filter(([, value]) => value !== null))
    return normalizer?.normalizeConfig?.(values) ?? values
}

export function normalizeGame<G extends { config?: GameConfig }, C extends GameConfig>(
    game: G,
    normalizer: GameConfigNormalizer<C>
): Omit<G, 'config'> & { config: C }
export function normalizeGame<G extends { config: GameConfig }>(
    game: G,
    normalizer?: Partial<GameConfigNormalizer>
): Omit<G, 'config'> & { config: GameConfig }
export function normalizeGame<G extends { config?: GameConfig }>(
    game: G,
    normalizer?: Partial<GameConfigNormalizer>
): Omit<G, 'config'> & { config?: GameConfig }
export function normalizeGame<G extends { config?: GameConfig }>(
    game: G,
    normalizer?: Partial<GameConfigNormalizer>
): Omit<G, 'config'> & { config?: GameConfig } {
    if (normalizer?.normalizeConfig === undefined) return game
    const { config, ...rest } = game
    return { ...rest, config: normalizeGameConfig(config ?? {}, normalizer) }
}
