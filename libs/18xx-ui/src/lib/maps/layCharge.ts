import type { ConstructionState, TrackRules } from '@tabletop/18xx'

export type LayCharge = { readonly cost: number; readonly colors: readonly string[] }

/**
 * What the company's next lay costs beside its terrain, grouped by the tile colours sharing a
 * charge; empty when no colour it may lay is charged.
 */
export function nextLayCharges(
    state: ConstructionState,
    rules: Pick<TrackRules, 'availableColors' | 'allowance'>
): readonly LayCharge[] {
    const charges: { cost: number; colors: string[] }[] = []
    for (const color of rules.availableColors(state)) {
        const allowance = rules.allowance(state, color, color !== 'yellow')
        if ('reason' in allowance) continue
        const charge = charges.find((entry) => entry.cost === allowance.cost)
        if (charge) charge.colors.push(color)
        else charges.push({ cost: allowance.cost, colors: [color] })
    }
    return charges.some((charge) => charge.cost > 0) ? charges : []
}

export function layChargeText(
    charges: readonly LayCharge[],
    money: (amount: number) => string
): string | undefined {
    if (!charges.length) return undefined
    if (charges.length === 1) {
        const [{ cost, colors }] = charges
        const tile = colors.length === 1 ? `This ${colors[0]} tile` : 'This tile'
        return `${tile} costs ${money(cost)} plus terrain`
    }
    const prices = charges.map(({ cost, colors }) => `${money(cost)} if ${colors.join(' or ')}`)
    return `This tile costs ${prices.join(', ')}, plus terrain`
}
