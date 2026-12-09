import type { ConstructionState, TrackRules } from '@tabletop/18xx'
import type { TitlePresentation } from '../session/titlePresentation.js'

const DefaultLayChargeName = 'tile fee'

export function titleLayChargeName(presentation: Pick<TitlePresentation, 'layChargeName'>): string {
    return presentation.layChargeName ?? DefaultLayChargeName
}

export type LayCharge = { readonly cost: number; readonly colors: readonly string[] }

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
