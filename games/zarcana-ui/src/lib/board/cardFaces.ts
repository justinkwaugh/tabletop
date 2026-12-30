import backEmblem from '$lib/images/back-emblem.webp'
import { isRoyalty, ONE_COIN_SIZE_MAX, suitOf } from '@tabletop/card-territory'
import {
    addLooks,
    type CoinFace,
    type CoinPlace,
    setCardRules,
    type BackDesign,
    suitIcon
} from '@tabletop/card-territory-ui'
import { LYING_LOOKS } from '@tabletop/card-territory-ui/lying'
import { CARD_URLS, TAROT_ART } from '@tabletop/card-territory-ui/tarot'
import { cardName, cardPower, Power } from '@tabletop/zarcana'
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
// rulebook's stickers draw it, those in perspective traced from them; the shared coin where
// another title's power does the same (the Magician's wild, the Hierophant's replacing, the
// Gateway's winged pyramid, Justice's trade, the World's chameleon).
const MAJOR_FACES: Partial<Record<Power, CoinFace>> = {
    [Power.Fool]: 'playTwice',
    [Power.Wild]: 'any',
    [Power.HighPriestess]: 'drawAgain',
    [Power.Empress]: 'cupLimitless',
    [Power.Emperor]: 'swordDemand',
    [Power.Hierophant]: 'replace',
    [Power.Lovers]: 'wasteland',
    [Power.Chariot]: 'rodTwice',
    [Power.Strength]: 'cupTwice',
    [Power.Hermit]: 'rodLimitless',
    [Power.WheelOfFortune]: 'hiddenTerritory',
    [Power.Justice]: 'trade',
    [Power.HangedMan]: 'destroySpace',
    [Power.Death]: 'swordTwice',
    [Power.Temperance]: 'discUnlimited',
    [Power.Devil]: 'reorientNeighbours',
    [Power.Tower]: 'destroyTerritory',
    [Power.Star]: 'drawFour',
    [Power.Moon]: 'transport',
    [Power.Sun]: 'buildFromHand',
    [Power.Judgement]: 'resurrect',
    [Power.World]: 'copy',
    [Power.Gateway]: 'relocate',
    [Power.Doppelganger]: 'mimicDiscard'
}

// The coin a card shows: its suit's power on a minor card; royalty's wild coin in the hand, where
// it is wild, and its suit's on the board, where it has its suit's power alone, as when it is
// about to be laid there; a major's or an extra card's own.
export function zarcanaCoinFaces(cardId: number, place: CoinPlace): readonly CoinFace[] {
    if (isFaceDownKey(cardId)) return []
    const suit = suitOf(cardId)
    if (suit !== undefined) return [place === 'hand' && isRoyalty(cardId) ? 'any' : suitIcon(suit)]
    const face = MAJOR_FACES[cardPower(cardId)]
    return face ? [face] : []
}

// The coin of a power used: a suit's, or the first of a major's or an extra card's. A wild
// power is recorded as the suit it took.
const SUIT_FACES: Partial<Record<Power, CoinFace>> = {
    [Power.Cup]: 'cup',
    [Power.Rod]: 'rod',
    [Power.Disc]: 'disc',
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

// Tells the shared drawing about Zarcana's cards: the tarot's art, their coins, the Gateway and the
// Doppelganger, and those laid face down; and gives it the pictures of its pyramids lying down.
export function useZarcanaCards() {
    addLooks(LYING_LOOKS)
    setCardRules({
        ...TAROT_ART,
        coinFaces: zarcanaCoinFaces,
        cardName: (cardId) => (isFaceDownKey(cardId) ? 'Face down' : cardName(cardId)),
        artUrl: (cardId) => extraArtUrl(cardId) ?? CARD_URLS[cardId],
        extraCard,
        faceDown: isFaceDownKey,
        backEmblem,
        backDesign: LIGHTNING_BACK,
        coinSizeMax: ONE_COIN_SIZE_MAX,
        // For the cards laid on one another.
        spaceGap: 18
    })
}
