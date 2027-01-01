import { Goods, spaced, type BeadValue, type Good, type VesselType } from '@tabletop/feudum'

export type CostPiece =
    | { readonly kind: 'shilling'; readonly count: number }
    /** R-4.3.3 */
    | {
          readonly kind: 'good'
          readonly good: Good
          readonly count: number
          readonly short?: true
      }
    /** R-4.4.2 */
    | { readonly kind: 'goods'; readonly count: number }
    /** R-4.4.2 A bead drawn from the general supply, its value unseen. */
    | { readonly kind: 'bead'; readonly count: number }
    | { readonly kind: 'marker'; readonly count: number }
    | { readonly kind: 'writ'; readonly count: number }
    | { readonly kind: 'seal'; readonly count: number }
    | { readonly kind: 'vp'; readonly count: number }
    /** R-4.2.2 */
    | { readonly kind: 'vessel'; readonly vessel: VesselType; readonly count: number }
    /** R-3.11.2 */
    | { readonly kind: 'beads'; readonly count: number; readonly bead: BeadValue }
    /** R-3.11.3 */
    | { readonly kind: 'pips'; readonly filled: number; readonly of: number }

export function costOfPrice(
    price: Partial<Record<Good, number>>,
    short: readonly Good[] = []
): readonly CostPiece[] {
    return Goods.flatMap((good): CostPiece[] => {
        const count = price[good]
        const ringed = short.includes(good) ? { short: true as const } : {}
        return count ? [{ kind: 'good', good, count, ...ringed }] : []
    })
}

const Singular: Record<
    Exclude<CostPiece['kind'], 'good' | 'beads' | 'pips' | 'vessel'>,
    readonly [string, string]
> = {
    shilling: ['shilling', 'shillings'],
    goods: ['good', 'goods'],
    bead: ['bead', 'beads'],
    marker: ['marker', 'markers'],
    writ: ['writ', 'writs'],
    seal: ['seal', 'seals'],
    vp: ['vp', 'vp']
}

function pieceWords(cost: CostPiece): string {
    if (cost.kind === 'good') {
        return `${cost.count} ${cost.good}${cost.short ? ', short' : ''}`
    }
    if (cost.kind === 'vessel') {
        return `${cost.count} ${spaced(cost.vessel)} from your supply`
    }
    if (cost.kind === 'beads') {
        return cost.count === 1 ? '1 bead turns to a seal' : `${cost.count} beads turn to seals`
    }
    if (cost.kind === 'pips') {
        return `${cost.filled} of ${cost.of} ${cost.of === 1 ? 'favour' : 'favours'} taken`
    }
    const [one, many] = Singular[cost.kind]
    return `${cost.count} ${cost.count === 1 ? one : many}`
}

export function costWords(costs: readonly CostPiece[], gives: readonly CostPiece[] = []): string {
    const paid = costs.map(pieceWords).join(', ')
    return gives.length > 0 ? `${paid} for ${gives.map(pieceWords).join(', ')}` : paid
}

export function costCount(count: number): string | undefined {
    return count === 1 ? undefined : `${count}`
}

/** R-4.6.2 One included, since prices are compared. */
export function priceCount(price: number): string {
    return `${price}`
}

export function gainedCount(count: number): string {
    return `+${count}`
}

/** In px. */
export const CostTabHeight = 34
export const CostPicture = { popup: 26, side: 22 } as const
