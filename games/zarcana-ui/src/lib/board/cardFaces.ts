import backEmblem from '$lib/images/back-emblem.webp'
import { ONE_COIN_SIZE_MAX } from '@tabletop/card-territory'
import {
    addLooks,
    type CoinFace,
    type CoinPlace,
    setCardRules,
    type BackDesign
} from '@tabletop/card-territory-ui'
import { BLACK_LOOKS } from '@tabletop/card-territory-ui/black'
import { LYING_LOOKS } from '@tabletop/card-territory-ui/lying'
import { CARD_URLS, TAROT_ART } from '@tabletop/card-territory-ui/tarot'
import { cardName, cardPower, Power, printedValue } from '@tabletop/zarcana'
import { ZARCANA_COINS } from './coins.js'
import { extraArtUrl, extraCard } from './extraCards.js'

// A card laid face down on the board is drawn under a key of its own, past every card's id: the
// hidden card's id beyond FACE_DOWN.
export const FACE_DOWN = 1000

export function faceDownKey(hiddenId: number): number {
    return FACE_DOWN + hiddenId
}

export function isFaceDownKey(cardId: number): boolean {
    return cardId >= FACE_DOWN
}

// The coin a major or an extra card shows: one, as every card in Zarcana has one action, as the
// rulebook's stickers draw it (coins.ts); the shared coin where another title's power does the same
// (the Hierophant's replacing, the Portal's winged pyramid, Justice's trade, the World's chameleon).
const MAJOR_FACES: Partial<Record<Power, CoinFace>> = {
    [Power.Fool]: ZARCANA_COINS.playTwice,
    [Power.Wild]: 'any',
    [Power.Magician]: ZARCANA_COINS.drawWild,
    [Power.HighPriestess]: ZARCANA_COINS.drawAgain,
    [Power.Empress]: ZARCANA_COINS.cupLimitless,
    [Power.Emperor]: ZARCANA_COINS.swordDemand,
    [Power.Hierophant]: 'replace',
    [Power.Lovers]: ZARCANA_COINS.wasteland,
    [Power.Chariot]: ZARCANA_COINS.rodTwice,
    [Power.Strength]: ZARCANA_COINS.cupTwice,
    [Power.Hermit]: ZARCANA_COINS.rodLimitless,
    [Power.WheelOfFortune]: ZARCANA_COINS.hiddenTerritory,
    [Power.Justice]: 'trade',
    [Power.HangedMan]: ZARCANA_COINS.destroySpace,
    [Power.Death]: ZARCANA_COINS.swordTwice,
    [Power.Temperance]: ZARCANA_COINS.coinUnlimited,
    [Power.Devil]: ZARCANA_COINS.reorientNeighbours,
    [Power.Tower]: ZARCANA_COINS.destroyTerritory,
    [Power.Star]: ZARCANA_COINS.drawFour,
    [Power.Moon]: ZARCANA_COINS.transport,
    [Power.Sun]: ZARCANA_COINS.buildFromHand,
    [Power.Judgement]: ZARCANA_COINS.resurrect,
    [Power.World]: 'copy',
    [Power.Portal]: 'relocate',
    [Power.Doppelganger]: ZARCANA_COINS.mimicDiscard
}

// The coin a card shows: its power's, royalty's its suit's alone once the Fool turns it over.
export function zarcanaCoinFaces(cardId: number, place: CoinPlace): readonly CoinFace[] {
    if (isFaceDownKey(cardId)) return []
    const face = powerCoin(cardPower(cardId, { royaltyWild: place !== 'turnedOver' }))
    return face ? [face] : []
}

// The coin of a power used: a suit's, or the first of a major's or an extra card's. A wild
// power is recorded as the suit it took.
const SUIT_FACES: Partial<Record<Power, CoinFace>> = {
    [Power.Cup]: 'cup',
    [Power.Rod]: 'rod',
    [Power.Coin]: 'coin',
    [Power.Sword]: 'sword'
}

export function powerCoin(power: Power): CoinFace | undefined {
    return SUIT_FACES[power] ?? MAJOR_FACES[power]
}

// The cards' minimal backs, light and dark, in the badge's colours: its night sky split by a bolt
// of lightning down the card from its middle, the bolt's gold running into the badge's ring,
// both edged in the flames' orange, the bolt ending in the badge's barbed arrowhead at the
// card's corner.
const LIGHTNING_BACK: BackDesign = {
    fill: '#452966',
    split: ['#452966', '#745c91'],
    halo: { color: '#f26a17', width: 3 },
    bolt: {
        points: [
            [152, -12],
            [102, 50],
            [126, 56],
            [36, 184],
            [60, 190],
            [5.4, 234.6]
        ],
        widths: [9, 8, 7, 4.5, 4],
        arrow: { length: 24, spread: 11, shaft: 3.4 },
        color: '#fccc0b',
        outline: { color: '#f26a17', width: 2.4 }
    },
    edgeLine: 5
}

// Tells the shared drawing about Zarcana's cards: the tarot's art, their coins, the Portal and the
// Doppelganger, and those laid face down; and gives it the pictures of its pyramids lying down.
export function useZarcanaCards() {
    addLooks(BLACK_LOOKS)
    addLooks(LYING_LOOKS)
    setCardRules({
        ...TAROT_ART,
        coinFaces: zarcanaCoinFaces,
        cardName: (cardId) => (isFaceDownKey(cardId) ? 'Face down' : cardName(cardId)),
        artUrl: (cardId) => extraArtUrl(cardId) ?? CARD_URLS[cardId],
        extraCard,
        namedValue: printedValue,
        faceDown: isFaceDownKey,
        backEmblem,
        backDesign: LIGHTNING_BACK,
        coinSizeMax: ONE_COIN_SIZE_MAX,
        // For the cards laid on one another.
        spaceGap: 18
    })
}
