import type { CardFlights, CardPose, Spot } from './cardFlights.svelte.js'

// The discards made into a new deck: turned over and cut in two, a half on each pile's place, the
// halves riffled together between them, and the pack pushed square and slid onto the deck's place.
// A few cards are drawn for the many.
const CARDS = 10

// When each part starts and how long it takes, in seconds; the halves' cards fall in turn.
const TURN = { time: 0.32, second: 0.05 }
const FALL = { at: 0.4, gap: 0.036, time: 0.17 }
const PUSH = { at: 0.9, time: 0.11 }
const HOME = { at: 0.95, time: 0.17 }
export const RESHUFFLE_TIME = HOME.at + HOME.time

type Piles = { readonly discard: readonly number[]; readonly deck: { readonly remaining: number } }

// Whether a move shuffles the discards into a new deck. Only that, or taking them back
// (`takesBack`), clears cards off the pile, those `spent` on the move among them. The deck's count
// may come out larger, smaller or the same.
export function reshuffles(
    from: Piles,
    to: Piles,
    { spent, takesBack }: { spent: readonly number[]; takesBack: boolean }
): boolean {
    if (takesBack) return false
    return [...from.discard, ...spent].some((cardId) => !to.discard.includes(cardId))
}

// The cards drawn for the pack, of those shuffled, the top one first.
export function packOf(shuffled: readonly number[]): number[] {
    return shuffled.slice(-CARDS).toReversed()
}

// Whether a card of the pack shows its face before it is turned over: the top one of each half,
// which hides those under it, and the one on top of the pile until the `coming` land there. The
// rest draw only their backs, faces being slow to draw.
export function showsFace(index: number, count: number, coming = 0): boolean {
    return index === 0 || index === topHalf(count) || index === coming
}
const topHalf = (count: number) => Math.ceil(count / 2)

export const packKey = (cardId: number) => `shuffle-${cardId}`

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const span = (t: number, start: number, time: number) => clamp((t - start) / time)
const smooth = (u: number) => u * u * (3 - 2 * u)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const hump = (u: number) => Math.sin(Math.PI * u)
// How far a card lies off true, from -1 to 1, the same for it each time.
const stray = (index: number, salt: number) => {
    const s = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
    return (s - Math.floor(s)) * 2 - 1
}

// Where one of `count` cards of the pack is, `t` seconds into the shuffle, by its place from the
// top of the discards: it starts on their place, `pile`, and ends on the deck's.
export function packPose(
    index: number,
    count: number,
    t: number,
    deck: Spot,
    pile: Spot
): CardPose {
    const { width, height } = deck
    const half = topHalf(count)
    const left = index < half
    const side = left ? -1 : 1
    const middle = (deck.x + pile.x) / 2
    // How many of its half lie under it, and when it falls among all of them.
    const under = left ? half - 1 - index : count - 1 - index
    const order = under * 2 + (left ? 0 : 1)

    const turning = span(t, left ? 0 : TURN.second, TURN.time)
    const turned = smooth(turning)
    const falling = span(t, FALL.at + order * FALL.gap, FALL.time)
    const fallen = smooth(falling)
    const loose = 1 - smooth(span(t, PUSH.at, PUSH.time))
    const home = smooth(span(t, HOME.at, HOME.time))

    const cut = mix(pile.x, middle + side * 0.6 * width, turned)
    const meshed = middle + side * 0.17 * width * loose
    const swell = 1 + 0.06 * hump(turning)
    return {
        x:
            mix(mix(cut, meshed, fallen), deck.x, home) +
            stray(index, 1) * 0.02 * width * fallen * loose,
        y:
            mix(pile.y, deck.y, turned) -
            hump(turning) * 0.12 * height -
            hump(falling) * 0.07 * height -
            under * 0.9 * turned * (1 - fallen) -
            order * 0.35 * fallen * (1 - home),
        width: width * swell,
        height: height * swell,
        turn: side * mix(9 * turned, 3.5 * loose, fallen) + stray(index, 2) * fallen * loose,
        over: Math.cos(Math.PI * turned),
        // Under every card flying on its own.
        z: (falling > 0.25 ? 100 + order : turning > 0.5 ? under : count - index) - 200
    }
}

// Plays the shuffle of `cardIds`, the pack as drawn, on `timeline` from `at`: they lie on the
// discard pile until then, but for those on their way there (`coming`), and are the deck once it
// is done.
export function playReshuffle(
    timeline: gsap.core.Timeline,
    flights: CardFlights,
    cardIds: readonly number[],
    coming: ReadonlySet<number>,
    at: number
) {
    const deckSpot = flights.drawPileSpot()
    const pileSpot = flights.discardPileSpot()
    if (!deckSpot || !pileSpot) return
    const clock = { t: 0 }
    const write = () => {
        const [deck, pile] = [deckSpot(), pileSpot()]
        if (!deck || !pile) return
        cardIds.forEach((cardId, index) => {
            flights.put(packKey(cardId), packPose(index, cardIds.length, clock.t, deck, pile))
        })
    }
    write()
    for (const cardId of coming) flights.hide(packKey(cardId))
    timeline.to(
        clock,
        { t: RESHUFFLE_TIME, duration: RESHUFFLE_TIME, ease: 'none', onUpdate: write },
        at
    )
    timeline.call(
        () => cardIds.forEach((cardId) => flights.hide(packKey(cardId))),
        [],
        at + RESHUFFLE_TIME
    )
}
