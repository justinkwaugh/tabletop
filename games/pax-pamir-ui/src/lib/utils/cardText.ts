import {
    ASSASSINATION_COST,
    BAGGAGE_COST,
    BRIBE_COST_PER_RANK,
    CONSOLIDATE_COST_PER_UNIT,
    EMPIRE_ADJECTIVES,
    EMPIRE_NAMES,
    Impact,
    Mode,
    REGIME_CHANGE_COST,
    REGIME_NAMES,
    REGION_NAMES,
    SpecialAction,
    UnitKind,
    WAZIRS,
    cardDefinition,
    type CardDefinition,
    type Region
} from '@tabletop/pax-pamir'

export const MODE_NAMES: Record<Mode, string> = {
    [Mode.Military]: 'Military',
    [Mode.Intelligence]: 'Intelligence',
    [Mode.Political]: 'Political',
    [Mode.Economic]: 'Economic'
}

export const UNIT_NAMES: Record<UnitKind, { one: string; many: string }> = {
    [UnitKind.Army]: { one: 'army', many: 'armies' },
    [UnitKind.Road]: { one: 'road', many: 'roads' },
    [UnitKind.Tribe]: { one: 'tribe', many: 'tribes' },
    [UnitKind.Spy]: { one: 'spy', many: 'spies' }
}

// What every star does for its owner, by the kind of the card, while that lies in the tableau.
export const STAR_USE: Record<Mode, string> = {
    [Mode.Military]: 'breaks ties for region rulers, Favors and Topples',
    [Mode.Intelligence]: 'adds one to your hand size',
    [Mode.Political]: 'adds one to your tableau size',
    [Mode.Economic]: 'protects one rupee from taxes'
}

const counted = (count: number, one: string, many: string) =>
    count === 1 ? `${/^[aeio]/.test(one) ? 'an' : 'a'} ${one}` : `${count} ${many}`

function unitsText({ mode, rank, region }: CardDefinition): string {
    const place = REGION_NAMES[region]
    switch (mode) {
        case Mode.Military:
            return `Put ${counted(rank, 'army', 'armies')} of your empire in ${place}.`
        case Mode.Economic:
            return `Build ${counted(rank, 'road', 'roads')} of your empire from ${place}.`
        case Mode.Political:
            return `Put ${counted(rank, 'tribe', 'tribes')} of yours in ${place}.`
        case Mode.Intelligence:
            return `Put ${counted(rank, 'spy', 'spies')} of yours on this card.`
    }
}

// What an impact does: with a card, at its rank and in its region; without, for any card.
export function impactText(impact: Impact, card?: CardDefinition): string {
    switch (impact) {
        case Impact.Garrison:
            return `Put one more army of your empire in ${card ? REGION_NAMES[card.region] : 'its region'}.`
        case Impact.Informants:
            return 'Put one more spy of yours on this card.'
        case Impact.Leveraged:
            return `Take ${card ? counted(card.rank, 'rupee', 'rupees') : 'a rupee for each star'} now, and pay ${card?.rank === 1 ? 'it' : 'them'} back when the card is discarded or taken back into your hand.`
    }
}

// What a special action does: with a card, at its rank and in its region; without, for any card.
export function actionText(action: SpecialAction, card?: CardDefinition): string {
    const amount = (one: string, many: string) => {
        if (!card) return `${counted(1, one, many)} for each star`
        return card.rank === 1 ? `one ${one}` : `up to ${card.rank} ${many}`
    }
    switch (action) {
        case SpecialAction.Campaign:
            return `Move armies of your empire to a neighboring region if you like. Then attack one empire there, eliminating ${amount('unit', 'units')}. You lose an army for each army you eliminate. Moving costs ${BAGGAGE_COST} rupees where your empire has no road.`
        case SpecialAction.Assassinate:
            return `Discard a card that has one of your spies on it. If it shows a Loyalty Prize, you may keep it as yours. Costs ${ASSASSINATION_COST} rupees.`
        case SpecialAction.Bribe:
            return `Take a card that has one of your spies on it from another player’s tableau into yours. Costs ${BRIBE_COST_PER_RANK} rupees for each star on that card.`
        case SpecialAction.CounterEspionage:
            return `Remove ${amount('enemy spy', 'enemy spies')} from cards that also have one of your spies.`
        case SpecialAction.Travel: {
            const far = !card
                ? 'your spies one card for each star'
                : card.rank === 1
                  ? 'one of your spies to the next card'
                  : `your spies up to ${card.rank} cards in all`
            return `Move ${far}, left or right. The tableaus form one ring, so a spy can pass from one player’s cards to the next.`
        }
        case SpecialAction.Tax: {
            const region = card ? REGION_NAMES[card.region] : 'the same region'
            return `Take ${amount('rupee', 'rupees')} from players with a card of ${region} in their tableau, or from such cards in the market. You must rule ${card ? region : 'that region'}.`
        }
        case SpecialAction.Commerce:
            return `Take ${amount('rupee', 'rupees')} from cards in the market.`
        case SpecialAction.Gift:
            return `Buy a gift for 2, 4 or 6 rupees. Each is worth one influence in your empire, or two with Koh-i-Noor active, and you can buy each only once. Or give another player ${amount('rupee', 'rupees')}.`
        case SpecialAction.Consolidate:
            return `Buy a unit for each star, for ${CONSOLIDATE_COST_PER_UNIT} rupees each: tribes and armies in the Wazir’s region, roads from it, and spies on cards of that region in any tableau.`
        case SpecialAction.RegimeChange:
            return `Change the regime to the one the Wazir shows. Costs ${REGIME_CHANGE_COST} rupees.`
    }
}

// The same for an action a Wazir lends, which has the rank of the card that hosts it.
export function lentText(action: SpecialAction, region: Region): string {
    const { regime } = WAZIRS[region]
    if (action === SpecialAction.RegimeChange && regime) {
        return `Change the regime to ${REGIME_NAMES[regime]}. Costs ${REGIME_CHANGE_COST} rupees.`
    }
    if (action === SpecialAction.Consolidate) {
        const place = REGION_NAMES[region]
        return `For each star of the host, buy one unit for ${CONSOLIDATE_COST_PER_UNIT} rupees: a tribe or an army in ${place}, a road from it, or a spy on any card of ${place} in a tableau.`
    }
    return actionText(action)
}

export type CardNote = {
    key: string
    impact?: Impact
    regime?: Mode
    text: string
    name: string
}

// What happens when a card is played, in the order it happens.
export function playNotes(cardId: number): CardNote[] {
    const card = cardDefinition(cardId)
    return [
        ...(card.regime
            ? [
                  {
                      key: 'regime',
                      regime: card.regime,
                      name: 'Regime change',
                      text: `The regime becomes ${REGIME_NAMES[card.regime]}.`
                  }
              ]
            : []),
        ...(card.patriot
            ? [
                  {
                      key: 'patriot',
                      name: `${EMPIRE_ADJECTIVES[card.patriot]} Patriot`,
                      text: `Worth one influence in ${EMPIRE_NAMES[card.patriot]}. If you are loyal to another empire, you change sides.`
                  }
              ]
            : []),
        { key: 'units', name: 'Units', text: unitsText(card) },
        ...card.impacts.map((impact) => ({
            key: impact,
            impact,
            name: IMPACT_NAMES[impact],
            text: impactText(impact, card)
        }))
    ]
}

export const IMPACT_NAMES: Record<Impact, string> = {
    [Impact.Garrison]: 'Garrison',
    [Impact.Informants]: 'Informants',
    [Impact.Leveraged]: 'Leveraged'
}
