import {
    FOODS,
    LUXURIES,
    MATERIALS,
    Good,
    GoodKind,
    countGoods,
    goodKind,
    holdsGoods,
    type GoodCounts
} from './goods.js'

// `varied` is the "D" of the player aid: goods of one kind must all differ.
export type Cost = {
    wood?: number
    stone?: number
    food?: number
    luxury?: number
    varied?: boolean
}

const KIND_GOODS: Record<GoodKind.Food | GoodKind.Luxury, readonly Good[]> = {
    [GoodKind.Food]: FOODS,
    [GoodKind.Luxury]: LUXURIES
}

export function costSize(cost: Cost): number {
    return (cost.wood ?? 0) + (cost.stone ?? 0) + (cost.food ?? 0) + (cost.luxury ?? 0)
}

export function plainCost(cost: Cost): Cost {
    const { varied: _varied, ...plain } = cost
    return plain
}

export function paymentProblem(cost: Cost, payment: readonly Good[]): string | undefined {
    const count = (kind: GoodKind) => payment.filter((good) => goodKind(good) === kind)
    const paid = countGoods(payment)
    if (paid[Good.Wood] !== (cost.wood ?? 0)) return 'That is not the wood it costs'
    if (paid[Good.Stone] !== (cost.stone ?? 0)) return 'That is not the stone it costs'
    const food = count(GoodKind.Food)
    const luxury = count(GoodKind.Luxury)
    if (food.length !== (cost.food ?? 0)) return 'That is not the food it costs'
    if (luxury.length !== (cost.luxury ?? 0)) return 'Those are not the luxuries it costs'
    if (cost.varied && new Set(food).size < food.length) return 'The food must all be different'
    if (cost.varied && new Set(luxury).size < luxury.length) {
        return 'The luxuries must all be different'
    }
    return undefined
}

function missingOfKind(
    held: GoodCounts,
    kind: GoodKind.Food | GoodKind.Luxury,
    needed: number,
    varied: boolean
): number {
    const usable = KIND_GOODS[kind].reduce(
        (sum, good) => sum + (varied ? Math.min(1, held[good]) : held[good]),
        0
    )
    return Math.max(0, needed - usable)
}

export type Shortfall = { wood: number; stone: number; food: number; luxury: number }

export function shortfall(cost: Cost, held: GoodCounts): Shortfall {
    const varied = cost.varied ?? false
    return {
        wood: Math.max(0, (cost.wood ?? 0) - held[Good.Wood]),
        stone: Math.max(0, (cost.stone ?? 0) - held[Good.Stone]),
        food: missingOfKind(held, GoodKind.Food, cost.food ?? 0, varied),
        luxury: missingOfKind(held, GoodKind.Luxury, cost.luxury ?? 0, varied)
    }
}

export function canAfford(cost: Cost, held: GoodCounts): boolean {
    return Object.values(shortfall(cost, held)).every((missing) => missing === 0)
}

function choicesOfKind(
    held: GoodCounts,
    goods: readonly Good[],
    needed: number,
    varied: boolean
): Good[][] {
    if (needed === 0) return [[]]
    return goods.flatMap((good, index) => {
        const limit = Math.min(varied ? 1 : needed, held[good], needed)
        const rest = goods.slice(index + 1)
        return Array.from({ length: limit }, (_unused, taken) => taken + 1).flatMap((taken) =>
            choicesOfKind(held, rest, needed - taken, varied).map((others) => [
                ...Array.from({ length: taken }, () => good),
                ...others
            ])
        )
    })
}

export function possiblePayments(cost: Cost, held: GoodCounts): Good[][] {
    if (!canAfford(cost, held)) return []
    const varied = cost.varied ?? false
    const materials = MATERIALS.flatMap((good) =>
        Array.from({ length: (good === Good.Wood ? cost.wood : cost.stone) ?? 0 }, () => good)
    )
    return choicesOfKind(held, FOODS, cost.food ?? 0, varied).flatMap((food) =>
        choicesOfKind(held, LUXURIES, cost.luxury ?? 0, varied).map((luxury) => [
            ...materials,
            ...food,
            ...luxury
        ])
    )
}

// Spends what the player has most of, so the last of a good is kept as a seed.
export function suggestedPayment(cost: Cost, held: GoodCounts): Good[] | undefined {
    const leavesFewest = (payment: readonly Good[]) => {
        const paid = countGoods(payment)
        return payment.reduce((sum, good) => sum + (held[good] - paid[good] === 0 ? 100 : 0), 0)
    }
    const spendsPlenty = (payment: readonly Good[]) =>
        payment.reduce((sum, good) => sum - held[good], 0)
    const rank = (payment: readonly Good[]) => leavesFewest(payment) + spendsPlenty(payment)
    return possiblePayments(cost, held).toSorted((a, b) => rank(a) - rank(b))[0]
}

export function canPayWith(
    cost: Cost,
    payment: readonly Good[],
    held: GoodCounts
): string | undefined {
    const problem = paymentProblem(cost, payment)
    if (problem) return problem
    return holdsGoods(held, countGoods(payment)) ? undefined : 'You do not have those goods'
}
