import { isMajor, isRoyalty, suitOf } from '@tabletop/card-territory'
import { suitIcon } from './icons.js'
import type { Point } from '@tabletop/common'
import { type FaceBox, emblemBoxes, emblemPlace } from './emblems.js'
import { cardArt } from './squareCut.js'
import { cardRules } from './cardRules.js'
import type { CardLayout } from './geometry.js'
import { centreMark, numeralBox } from './centreNumeral.js'
import {
    type DodgeCircle,
    MINIMAL_MAJOR_DODGE,
    MINIMAL_PIP_DODGE,
    MINIMAL_ROYAL_DODGE,
    TAROT_DODGE
} from './dodgeZones.js'

// What a pyramid alone on a card stands aside from, from the circles placed on the /dodge page
// (board/dodgeZones.ts): on the tarot art its circles, placed on the art, so they follow it onto
// a square tile's cut; on a minimal face its circles, placed in its emblem's box, so they follow
// the emblem between an upright card and a square tile, with what is worked out for every face
// (the rest of the emblem's middle, the number and royalty's crown, emblems.ts). A minimal face
// without circles yet keeps the key boxes chosen before them.

// A circle on the upright card, centred on 0,0, y down.
export type FaceCircle = { x: number; y: number; r: number; weight: number }

// Which circles a card's face dodges: the tarot art's its own; a minimal face's its major's, or
// its suit's pips' or royalty's, shared by every pip or every royal card of the suit.
export function dodgeSet(cardId: number, plain: boolean): readonly DodgeCircle[] {
    if (cardRules.dodge) return cardRules.dodge(cardId)
    const extra = cardRules.extraCard(cardId)?.dodge
    if (extra) return plain ? extra.minimal : extra.art
    if (!plain) return TAROT_DODGE[cardId] ?? []
    if (isMajor(cardId)) return MINIMAL_MAJOR_DODGE[cardId] ?? []
    const suit = suitOf(cardId)
    if (suit === undefined) return []
    return (isRoyalty(cardId) ? MINIMAL_ROYAL_DODGE : MINIMAL_PIP_DODGE)[suitIcon(suit)]
}

// Where a face's circles lie on the card, `width` by `height`.
export function faceCircles(
    cardId: number,
    width: number,
    height: number,
    plain: boolean,
    circles: readonly DodgeCircle[] = dodgeSet(cardId, plain)
): FaceCircle[] {
    if (cardRules.face) {
        // A title's own face: hundredths of the card's shorter side, about its centre.
        const unit = Math.min(width, height)
        return circles.map(([x, y, r, weight]) => ({
            x: ((x - 50) / 100) * unit,
            y: ((y - 50) / 100) * unit,
            r: (r / 100) * unit,
            weight
        }))
    }
    if (!plain) {
        const art = cardArt(cardId, width, height)
        return circles.map(([x, y, r, weight]) => ({
            x: art.x + x * art.width,
            y: art.y + y * art.height,
            r: r * art.width,
            weight
        }))
    }
    const { y: middle, size } = emblemPlace(width, height)
    return circles.map(([x, y, r, weight]) => ({
        x: ((x - 50) / 100) * size,
        y: middle + ((y - 50) / 100) * size,
        r: (r / 100) * size,
        weight
    }))
}

// A point and radius on the card back in the units its face's circles are kept in.
export function faceToSet(
    cardId: number,
    width: number,
    height: number,
    plain: boolean,
    at: Point,
    r: number
): { x: number; y: number; r: number } {
    if (cardRules.face) {
        const unit = Math.min(width, height)
        return { x: (at.x / unit) * 100 + 50, y: (at.y / unit) * 100 + 50, r: (r / unit) * 100 }
    }
    if (!plain) {
        const art = cardArt(cardId, width, height)
        return {
            x: (at.x - art.x) / art.width,
            y: (at.y - art.y) / art.height,
            r: r / art.width
        }
    }
    const { y: middle, size } = emblemPlace(width, height)
    return {
        x: (at.x / size) * 100 + 50,
        y: ((at.y - middle) / size) * 100 + 50,
        r: (r / size) * 100
    }
}

// How the faces are drawn, for what tells them: minimal or the art, and their numbers.
export type FaceLook = Pick<CardLayout, 'plain' | 'numberSize' | 'largeNumerals' | 'namedNumerals'>

// What a lone pyramid on the face keeps off, each circle as the square of its area.
export function faceDodgeBoxes(
    cardId: number,
    width: number,
    height: number,
    { plain = false, numberSize = 1, largeNumerals, namedNumerals = false }: FaceLook,
    circles: readonly DodgeCircle[] = dodgeSet(cardId, plain)
): FaceBox[] {
    const placed = faceCircles(cardId, width, height, plain, circles).map(
        ({ x, y, r, weight }): FaceBox => {
            const half = (r * Math.sqrt(Math.PI)) / 2
            return { left: x - half, right: x + half, top: y - half, bottom: y + half, weight }
        }
    )
    if (!plain) {
        return largeNumerals && !cardRules.face && centreMark(cardId, namedNumerals) !== undefined
            ? [numeralBox(width, height, numberSize), ...placed]
            : placed
    }
    return [...emblemBoxes(width, height, cardId, circles.length === 0, numberSize), ...placed]
}
