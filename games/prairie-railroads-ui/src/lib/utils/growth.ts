import type { GameAction } from '@tabletop/common'
import {
    CARD_TOTALS,
    CardKind,
    isChooseGrowth,
    isDrawCard,
    isPlayCard,
    isRollGrowth,
    type HydratedPrairieGameState,
    type IncomeGain
} from '@tabletop/prairie-railroads'

export type GrowthResult = {
    dice: readonly [number, number]
    // The city that grew, from the roll or from the card's player's choice.
    grown: { cityId: string; gains: readonly IncomeGain[] } | undefined
    // The roll's two cities, when both had already grown.
    bothGrown: readonly [string, string] | undefined
}

// The growth the Construct Track in play discovered, read from its actions' input and metadata.
export function growthResult(
    state: HydratedPrairieGameState,
    actions: readonly GameAction[]
): GrowthResult | undefined {
    if (state.cardInPlay?.kind !== CardKind.ConstructTrack) {
        return undefined
    }
    const start = actions.findLastIndex((action) => isPlayCard(action) || isDrawCard(action))
    const card = actions.slice(start < 0 ? 0 : start)
    const roll = card.find((action) => isRollGrowth(action))
    if (!roll?.metadata) {
        return undefined
    }
    const { dice, cityId, incomeGains } = roll.metadata
    if (cityId) {
        return { dice, grown: { cityId, gains: incomeGains }, bothGrown: undefined }
    }
    const row = state.map.growthRow(dice[0] * 10 + dice[1])
    const choice = card.find((action) => isChooseGrowth(action))
    return {
        dice,
        grown: choice
            ? { cityId: choice.cityId, gains: choice.metadata?.incomeGains ?? [] }
            : undefined,
        bothGrown: [row.primaryId, row.secondaryId]
    }
}

export type GrowthChoiceButton = { cityId: string; name: string; gains: IncomeGain[] }

// A button per city the card's player may grow, with what each railroad would gain.
export function growthChoiceButtons(
    state: HydratedPrairieGameState,
    targets: readonly string[]
): GrowthChoiceButton[] {
    return targets.map((cityId) => ({
        cityId,
        name: state.map.city(cityId).name,
        gains: state.growthIncomeGains(cityId)
    }))
}

export type Counters = { dividendsPlayed: number; dividendsTotal: number; deck: number }

// The public counts every view shows: Pay Dividends played, and cards left in the Draw deck.
export function counters(state: HydratedPrairieGameState): Counters {
    return {
        dividendsPlayed: state.dividendsPlayed(),
        dividendsTotal: CARD_TOTALS[CardKind.PayDividends],
        deck: state.drawDeck.count()
    }
}
