import type { GoodsChoice, Offer, OfferNeed, Ritual } from '@tabletop/great-zimbabwe'

export type RitualPart = string

export function craftsmanPart(craftsmanId: string): RitualPart {
    return `craftsman:${craftsmanId}`
}

export function resourcePart(cell: string): RitualPart {
    return `resource:${cell}`
}

export function partsOf(offer: Offer): RitualPart[] {
    const { good } = offer
    const parts = [craftsmanPart(good.craftsmanId), resourcePart(good.resourceCell)]
    if (good.secondResourceCell !== undefined) parts.push(resourcePart(good.secondResourceCell))
    if (good.input) {
        parts.push(craftsmanPart(good.input.craftsmanId), resourcePart(good.input.resourceCell))
    }
    return parts
}

export type RitualPlan = {
    offers?: Offer[]
    chosen: RitualPart[]
    avoided: RitualPart[]
}

type Wish = { part: RitualPart; out: boolean }

function using(part: RitualPart): OfferNeed {
    return (offer) => partsOf(offer).includes(part)
}

function chosenWith(choose: GoodsChoice, offers: readonly Offer[], wishes: readonly Wish[]) {
    const out = new Set(wishes.filter((wish) => wish.out).map((wish) => wish.part))
    const wanted = wishes.filter((wish) => !wish.out).map((wish) => using(wish.part))
    const allowed =
        out.size > 0
            ? offers.filter((offer) => !partsOf(offer).some((part) => out.has(part)))
            : offers
    return choose(allowed, wanted)
}

function cheapestOf(ritual: Ritual): GoodsChoice {
    return (offers, needs) => ritual.cheapest(offers, needs)
}

// The search keeps the first of several rituals that cost the same, so the offers nearest the
// ritual in hand go first: a press changes no more than it must and gives up what came in last.
function nearestFirst(
    offers: readonly Offer[],
    enteredAtPress: ReadonlyMap<RitualPart, number>
): Offer[] {
    const ranked = offers.map((offer) => {
        const held = partsOf(offer).flatMap((part) => enteredAtPress.get(part) ?? [])
        return { offer, shared: held.length, age: held.reduce((sum, at) => sum + at, 0) }
    })
    return ranked.sort((a, b) => b.shared - a.shared || a.age - b.age).map((each) => each.offer)
}

export type RitualParts = {
    usable: Set<RitualPart>
    spare: Set<RitualPart>
}

export function ritualParts(ritual: Ritual, offers: readonly Offer[]): RitualParts {
    const usable = new Set<RitualPart>()
    const spare = new Set<RitualPart>()
    const all = new Set(offers.flatMap(partsOf))
    const cheapest = new Set(ritual.cheapest(offers)?.flatMap(partsOf))
    if (cheapest.size === 0) return { usable, spare }
    for (const part of all) {
        if (!cheapest.has(part)) spare.add(part)
        else if (chosenWith(cheapestOf(ritual), offers, [{ part, out: true }])) spare.add(part)
        if (usable.has(part)) continue
        for (const found of ritual.cheapest(offers, [using(part)])?.flatMap(partsOf) ?? []) {
            usable.add(found)
        }
    }
    return { usable, spare }
}

// The latest press is always met; an earlier one is held to while a ritual can still meet it.
// A press no ritual can meet changes nothing, so a plan once found is never lost.
export function planRitual(
    ritual: Ritual,
    offers: readonly Offer[],
    presses: readonly RitualPart[],
    choose: GoodsChoice = cheapestOf(ritual)
): RitualPlan {
    let wishes: Wish[] = []
    let plan = choose(offers, [])
    let enteredAtPress = new Map<RitualPart, number>(
        plan?.flatMap(partsOf).map((part) => [part, 0])
    )
    presses.forEach((part, index) => {
        if (!plan) return
        const ordered = nearestFirst(offers, enteredAtPress)
        const kept: Wish[] = [{ part, out: enteredAtPress.has(part) }]
        let next = chosenWith(choose, ordered, kept)
        if (!next) return
        for (const earlier of wishes) {
            if (earlier.part === part) continue
            const both = chosenWith(choose, ordered, [...kept, earlier])
            if (!both) continue
            kept.push(earlier)
            next = both
        }
        const held = enteredAtPress
        enteredAtPress = new Map(
            next.flatMap(partsOf).map((used) => [used, held.get(used) ?? index + 1])
        )
        wishes = kept
        plan = next
    })
    return {
        offers: plan,
        chosen: wishes.filter((wish) => !wish.out).map((wish) => wish.part),
        avoided: wishes.filter((wish) => wish.out).map((wish) => wish.part)
    }
}
