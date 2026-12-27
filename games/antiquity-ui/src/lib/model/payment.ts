import {
    GOODS,
    canPayWith,
    goodKind,
    type Cost,
    type Good,
    type GoodCounts
} from '@tabletop/antiquity'

export function choicesFor(
    cost: Cost,
    held: GoodCounts,
    payment: readonly Good[],
    index: number
): Good[] {
    const paid = payment[index]
    if (paid === undefined) return []
    return GOODS.filter(
        (good) =>
            goodKind(good) === goodKind(paid) &&
            canPayWith(cost, payment.with(index, good), held) === undefined
    )
}

export function exchangeGood(
    cost: Cost,
    held: GoodCounts,
    payment: readonly Good[],
    index: number
): Good[] {
    const choices = choicesFor(cost, held, payment, index)
    const next = choices[(choices.indexOf(payment[index]) + 1) % choices.length]
    return next === undefined ? [...payment] : payment.with(index, next)
}

export function canExchange(
    cost: Cost,
    held: GoodCounts,
    payment: readonly Good[],
    index: number
): boolean {
    return choicesFor(cost, held, payment, index).length > 1
}
