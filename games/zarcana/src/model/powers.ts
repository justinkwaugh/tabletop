import { isRoyalty, Major, majorOf, Suit, suitOf } from '@tabletop/card-territory'
import { DOPPELGANGER, PORTAL } from './cards.js'

export enum Power {
    // Grow one of your pyramids a size, or clone one beside it.
    Cup = 'cup',
    // Move the minion where it points.
    Rod = 'rod',
    // Build a territory from the draw pile where the minion points.
    Coin = 'coin',
    // Attack a pyramid where the minion points, or the card if nobody stands there.
    Sword = 'sword',
    // A cup, rod, coin or sword, chosen as it is used.
    Wild = 'wild',
    Fool = 'fool',
    // A card drawn, then a wild power.
    Magician = 'magician',
    HighPriestess = 'highPriestess',
    Empress = 'empress',
    Emperor = 'emperor',
    Hierophant = 'hierophant',
    Lovers = 'lovers',
    Chariot = 'chariot',
    Strength = 'strength',
    Hermit = 'hermit',
    WheelOfFortune = 'wheelOfFortune',
    Justice = 'justice',
    HangedMan = 'hangedMan',
    Death = 'death',
    Temperance = 'temperance',
    Devil = 'devil',
    Tower = 'tower',
    Star = 'star',
    Moon = 'moon',
    Sun = 'sun',
    Judgement = 'judgement',
    World = 'world',
    Portal = 'portal',
    Doppelganger = 'doppelganger'
}

export type SuitPower = Power.Cup | Power.Rod | Power.Coin | Power.Sword

export const SUIT_POWERS = [Power.Cup, Power.Rod, Power.Coin, Power.Sword] as const

// The rulebook's restriction icons: what the minion using a power must be, and the limits it
// must keep to.
export type Restrictions = {
    // Only an upright minion.
    upright?: boolean
    // Only a minion lying down.
    lying?: boolean
    // Only a minion on a card, not in the wasteland.
    onCard?: boolean
    // No more than three pyramids in a space.
    population?: boolean
    // No more than six cards in the hand.
    handLimit?: boolean
    // The minion stands up once the power is used.
    standUp?: boolean
}

const RESTRICTIONS: Record<Power, Restrictions> = {
    [Power.Cup]: { upright: true, onCard: true, population: true },
    [Power.Rod]: { lying: true, population: true, standUp: true },
    [Power.Coin]: { onCard: true },
    [Power.Sword]: {},
    [Power.Wild]: {},
    [Power.Fool]: {},
    [Power.Magician]: {},
    [Power.HighPriestess]: { handLimit: true },
    [Power.Empress]: { upright: true },
    [Power.Emperor]: { handLimit: true },
    [Power.Hierophant]: { standUp: true },
    [Power.Lovers]: { standUp: true },
    [Power.Chariot]: { population: true, standUp: true },
    [Power.Strength]: { upright: true, onCard: true, population: true },
    [Power.Hermit]: { standUp: true },
    [Power.WheelOfFortune]: { onCard: true },
    [Power.Justice]: {},
    [Power.HangedMan]: {},
    [Power.Death]: {},
    [Power.Temperance]: {},
    [Power.Devil]: {},
    [Power.Tower]: {},
    [Power.Star]: {},
    [Power.Moon]: { onCard: true, standUp: true },
    [Power.Sun]: { onCard: true },
    [Power.Judgement]: { handLimit: true },
    [Power.World]: {},
    [Power.Portal]: { onCard: true, population: true, standUp: true },
    [Power.Doppelganger]: {}
}

export function restrictionsOf(power: Power): Restrictions {
    return RESTRICTIONS[power]
}

const SUIT_POWER: Record<Suit, SuitPower> = {
    [Suit.Cups]: Power.Cup,
    [Suit.Rods]: Power.Rod,
    [Suit.Coins]: Power.Coin,
    [Suit.Swords]: Power.Sword
}

export function suitPower(suit: Suit): SuitPower {
    return SUIT_POWER[suit]
}

export function isSuitPower(power: Power): power is SuitPower {
    return SUIT_POWERS.some((suit) => suit === power)
}

const MAJOR_POWER: Record<Major, Power> = {
    [Major.Fool]: Power.Fool,
    [Major.Magician]: Power.Magician,
    [Major.HighPriestess]: Power.HighPriestess,
    [Major.Empress]: Power.Empress,
    [Major.Emperor]: Power.Emperor,
    [Major.Hierophant]: Power.Hierophant,
    [Major.Lovers]: Power.Lovers,
    [Major.Chariot]: Power.Chariot,
    [Major.Strength]: Power.Strength,
    [Major.Hermit]: Power.Hermit,
    [Major.WheelOfFortune]: Power.WheelOfFortune,
    [Major.Justice]: Power.Justice,
    [Major.HangedMan]: Power.HangedMan,
    [Major.Death]: Power.Death,
    [Major.Temperance]: Power.Temperance,
    [Major.Devil]: Power.Devil,
    [Major.Tower]: Power.Tower,
    [Major.Star]: Power.Star,
    [Major.Moon]: Power.Moon,
    [Major.Sun]: Power.Sun,
    [Major.Judgement]: Power.Judgement,
    [Major.World]: Power.World
}

// A card's power, on the board or played from the hand. Royalty is wild, but for the Fool, who
// gives it its suit's power alone.
export function cardPower(cardId: number, { royaltyWild = true } = {}): Power {
    if (cardId === PORTAL) return Power.Portal
    if (cardId === DOPPELGANGER) return Power.Doppelganger
    const suit = suitOf(cardId)
    if (suit !== undefined) {
        return royaltyWild && isRoyalty(cardId) ? Power.Wild : suitPower(suit)
    }
    const major = majorOf(cardId)
    if (major === undefined) throw Error(`Card ${cardId} has no power`)
    return MAJOR_POWER[major]
}

// How many times the one minion may use the power: the Chariot moves and Strength grows or clones
// once or twice. The Fool turns over two cards.
export function useCount(power: Power): number {
    return [Power.Chariot, Power.Strength, Power.Fool].includes(power) ? 2 : 1
}

// Which suit powers a power lets its minion use, for the cups, rods, coins and swords it acts
// like: the wild powers any, the majors that act as one of them that one.
export function suitPowersOf(power: Power): readonly SuitPower[] {
    if (power === Power.Wild) return SUIT_POWERS
    if (isSuitPower(power)) return [power]
    return []
}
