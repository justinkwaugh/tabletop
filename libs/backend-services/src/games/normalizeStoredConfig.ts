import { normalizeGameConfig, type GameConfig, type GameConfigNormalizer } from '@tabletop/common'

export type ConfigNormalizerLookup = (titleId: string) => Partial<GameConfigNormalizer> | undefined

export function normalizeStoredConfig(
    titleId: string,
    config: GameConfig,
    lookup: ConfigNormalizerLookup | undefined,
    context: string
): GameConfig {
    const normalizer = lookup?.(titleId)
    if (!normalizer?.normalizeConfig) return config
    try {
        return normalizeGameConfig(config, normalizer)
    } catch (error) {
        console.warn(`Could not normalize config for ${context} (${titleId})`, error)
        return config
    }
}
