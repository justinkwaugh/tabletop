import {
    WOOD,
    suggestPayment,
    type Good,
    type HolderId,
    type Ingredient,
    type Payment,
    type Source
} from '@tabletop/roads-and-boats'

function payerFirst(sources: readonly Source[], first?: HolderId): Source[] {
    return sources.toSorted((a, b) => Number(b.from === first) - Number(a.from === first))
}

function allows(ingredients: readonly Ingredient[], good: Good): boolean {
    return ingredients.some(({ goods }) => goods.length > 1 && goods.includes(good))
}

// Payments take from the end of the goods that will do.
function preferring(ingredients: readonly Ingredient[], wood?: Good): readonly Ingredient[] {
    if (wood === undefined || !allows(ingredients, wood)) return ingredients
    return ingredients.map(({ goods, count }) => ({
        goods: goods.toSorted((a, b) => Number(a === wood) - Number(b === wood)),
        count
    }))
}

export function payersFor(
    sources: readonly Source[],
    ingredients: readonly Ingredient[]
): HolderId[] {
    const wanted = new Set(ingredients.flatMap(({ goods }) => goods))
    return sources
        .filter(({ goods }) => goods.some(({ good }) => wanted.has(good)))
        .map(({ from }) => from)
}

function woodsFor(sources: readonly Source[], ingredients: readonly Ingredient[]): readonly Good[] {
    const held = WOOD.filter(
        (good) =>
            allows(ingredients, good) &&
            sources.some(({ goods }) => goods.some((amount) => amount.good === good))
    )
    return held.length > 1 ? held.toReversed() : []
}

export function paymentFrom(
    sources: readonly Source[],
    ingredients: readonly Ingredient[],
    { times = 1, payer, wood }: { times?: number; payer?: HolderId; wood?: Good } = {}
): Payment | undefined {
    return suggestPayment(payerFirst(sources, payer), preferring(ingredients, wood), times)
}

// One of the ways to pay for something, by whose goods go first and by what kind of wood.
export type Way = { readonly key: string; readonly payment: Payment }

export function waysToPay(
    sources: readonly Source[],
    ingredients: readonly Ingredient[],
    times: number
): Way[] {
    const woods = woodsFor(sources, ingredients)
    const ways = payersFor(sources, ingredients).flatMap((payer) =>
        (woods.length > 0 ? woods : [undefined]).flatMap((wood) => {
            const payment = paymentFrom(sources, ingredients, { times, payer, wood })
            return payment ? [{ key: keyOf(payment), payment }] : []
        })
    )
    if (ways.length === 0) {
        const payment = paymentFrom(sources, ingredients, { times })
        return payment ? [{ key: keyOf(payment), payment }] : []
    }
    return ways.filter(({ key }, index) => ways.findIndex((way) => way.key === key) === index)
}

function keyOf(payment: Payment): string {
    return payment
        .map(({ from, goods }) => {
            const paid = goods.map(({ good, count }) => `${count} ${good}`).toSorted()
            return `${from}: ${paid}`
        })
        .toSorted()
        .join('; ')
}

export function isPayerOpen(
    sources: readonly Source[],
    ingredients: readonly Ingredient[],
    times = 1
): boolean {
    const payers = payersFor(sources, ingredients)
    if (payers.length < 2) return false
    const payments = payers.map((payer) => paymentFrom(sources, ingredients, { times, payer }))
    return new Set(payments.map((payment) => payment && keyOf(payment))).size > 1
}
