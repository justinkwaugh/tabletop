import { Mode, SpecialAction } from './modes.js'
import { REGION_NAMES, Region } from './regions.js'

// Khyber Knives: a region's Wazir card belongs to its ruler and lends its two actions, one a turn,
// to a card of the ruler's tableau.
export type WazirDefinition = {
    actions: readonly SpecialAction[]
    // What its Regime Change changes the regime to.
    regime?: Mode
}

export const WAZIRS: Record<Region, WazirDefinition> = {
    [Region.Transcaspian]: { actions: [SpecialAction.Consolidate, SpecialAction.Campaign] },
    [Region.Kabul]: {
        actions: [SpecialAction.Consolidate, SpecialAction.RegimeChange],
        regime: Mode.Military
    },
    [Region.Punjab]: {
        actions: [SpecialAction.Consolidate, SpecialAction.RegimeChange],
        regime: Mode.Economic
    },
    [Region.Persia]: {
        actions: [SpecialAction.Consolidate, SpecialAction.RegimeChange],
        regime: Mode.Intelligence
    },
    [Region.Herat]: {
        actions: [SpecialAction.Consolidate, SpecialAction.RegimeChange],
        regime: Mode.Political
    },
    [Region.Kandahar]: { actions: [SpecialAction.Consolidate, SpecialAction.Travel] }
}

export function wazirName(region: Region): string {
    return `Wazir of ${REGION_NAMES[region]}`
}
