import type { Component } from 'svelte'
import { isMajor, tarotCardName } from '@tabletop/card-territory'
import type { CoinFace } from './icons.js'
import type { BackDesign } from './cardBacks.js'
import type { DodgeCircle } from './dodgeZones.js'
import type { Emblem } from './emblems.js'
import type { PrintedNumeral } from './centreNumeral.js'
import type { PileGroup } from '../model/pileGroups.js'

// A title's own drawing of a card's face, upright and centred on 0,0, `width` by `height`, light
// or dark.
export type FaceProps = {
    cardId: number
    width: number
    height: number
    dark: boolean
}

// A title's own drawing of its cards' back, upright and centred on 0,0, `width` by `height`,
// filling the card, which clips it and is edged over it: `edge`, a tarot card being 140 across.
export type BackProps = { width: number; height: number }
export type TitleBack = {
    picture: Component<BackProps>
    edge: { width: number; color: string }
}

// A card a title adds to the tarot's 78, drawn as a major is: what the library keeps for the
// tarot's own cards by their ids (emblems.ts, squareFocus.ts, dodgeZones.ts).
export type ExtraCard = {
    // What stands for its numeral.
    mark: string
    // That as its art prints it (board/centreNumeral.ts).
    printed: PrintedNumeral
    // Its minimal face's emblem, and how much larger than drawn it is shown (MAJOR_SCALE).
    emblem: Emblem
    emblemScale?: number
    // The centre of its square tile, as shares of its art's width and height.
    square: { across: number; focus: number }
    // What a lone pyramid stands aside from, on its art and on its minimal face.
    dodge: { art: readonly DodgeCircle[]; minimal: readonly DodgeCircle[] }
}

// What a title tells the shared card drawing about its cards: the coins each card shows, its
// name, its art, and whether it lies face down; for a deck that is not the tarot, the drawing of
// its faces, what a pyramid on one stands aside from, how a pile of them is grouped, and how long
// its tall cards are. A title sets them once, as it loads (setCardRules); they default to the
// tarot's names, without coins or art. A tarot title takes its art from
// @tabletop/card-territory-ui/tarot (TAROT_ART), which no other title loads.
// Where a card is drawn, for the coins it shows there: in a hand (or played from one), on the
// board, or turned over from the draw pile to be used at once. Zarcana's royalty is wild, but only
// its suit where the Fool turned it over.
export type CoinPlace = 'hand' | 'board' | 'turnedOver'

export type CardRules = {
    coinFaces: (cardId: number, place: CoinPlace) => readonly (CoinFace | undefined)[]
    cardName: (cardId: number) => string
    artUrl: (cardId: number) => string | undefined
    // The picture of the tarot's back (TAROT_ART).
    tarotBackUrl?: string
    // The ground and lettering of the name banners drawn on the tarot art (TAROT_ART).
    banner?: { groundUrl: string; fontUrl: string; ofFontUrl: string }
    // A card of the title's own beside the tarot's.
    extraCard: (cardId: number) => ExtraCard | undefined
    // A card on the board laid face down, drawn by its back.
    faceDown: (cardId: number) => boolean
    // What an ace or royalty is worth, for a title that scores by its cards: numbered with the rest
    // where the player has the art's numbers drawn, as their art names them alone.
    namedValue?: (cardId: number) => number
    // The title's emblem, drawn on its cards' backs with the minimal faces, on a white back or a
    // black one as the faces are light or dark; without it the backs keep the tarot's.
    backEmblem?: string
    // How the minimal backs are drawn round the emblem, if not plain white or black (BackDesign).
    backDesign?: BackDesign
    // The title's own back, in place of the emblem's.
    back?: TitleBack
    // The title's own faces, light and dark, in place of the tarot art and the minimal faces.
    face?: Component<FaceProps>
    // Where on a face a lone pyramid would hide what matters; the tarot's, if not given. On a
    // title's own face, each circle's centre and radius are in hundredths of the card's shorter
    // side, its centre at 50, 50.
    dodge?: (cardId: number) => readonly DodgeCircle[]
    // Whether a face has a name along its foot for the pyramids to keep clear of; the tarot
    // art's, and a minimal face's on the majors, if not given.
    named?: (cardId: number) => boolean
    // The groups a pile's cards are laid out in to read; the tarot's majors and suits, if not
    // given.
    pileGroups?: (cardIds: readonly number[]) => PileGroup[]
    // A tall card's long side in table units, its short side a tarot card's 140: a tarot card's
    // 240, or a playing card's 196.
    tallLong: number
    // The room between one space's card and the next, in table units: more for a title whose cards
    // lie in piles, those under the top one reaching past it (board/pile.ts).
    spaceGap: number
    // How large the view menu lets the coins be drawn, if not COIN_SIZE_RANGE.max: larger for a
    // title whose cards have one coin each.
    coinSizeMax?: number
}

export const cardRules: CardRules = {
    coinFaces: () => [],
    cardName: tarotCardName,
    artUrl: () => undefined,
    extraCard: () => undefined,
    faceDown: () => false,
    tallLong: 240,
    spaceGap: 10
}

// Whether a card is drawn as the majors are: numbered over its art and named on every face.
export function drawnAsMajor(cardId: number): boolean {
    return isMajor(cardId) || cardRules.extraCard(cardId) !== undefined
}

export function setCardRules(rules: Partial<CardRules>) {
    Object.assign(cardRules, rules)
}
