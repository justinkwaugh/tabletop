import { assertExists } from '@tabletop/common'
import { card, isRed } from '@tabletop/koenigrufen'
import { CardArt, UniformRedPipArt } from '$lib/images/cards.generated.js'
import { ClassicCardArt, ClassicUniformRedPipArt } from '$lib/images/classicCards.generated.js'
import { MinimalCardArt, MinimalUniformRedPipArt } from '$lib/images/minimalCards.generated.js'
import { CardDeck, shownPip, type CardStyle } from './cardStyle.js'

type Pack = {
    faces: Readonly<Record<string, string>>
    redPips: Readonly<Record<string, string>>
}

const Packs: Readonly<Record<CardDeck, Pack>> = {
    [CardDeck.TarotNouveau]: { faces: CardArt, redPips: UniformRedPipArt },
    [CardDeck.IndustrieUndGlueck]: { faces: ClassicCardArt, redPips: ClassicUniformRedPipArt },
    [CardDeck.Minimal]: { faces: MinimalCardArt, redPips: MinimalUniformRedPipArt }
}

// Every face the pack may show, so a face first shown mid-hand (a talon card, an open hand) can be
// fetched ahead.
export function packArt(deck: CardDeck): string[] {
    const { faces, redPips } = Packs[deck]
    return [...Object.values(faces), ...Object.values(redPips)]
}

// The face in the chosen pack. Under "Red 10–7" the red 1 2 3 4 show as 10 9 8 7: the Tarot
// Nouveau's own, for the Industrie und Glück pack, which has none, faces laid out from its red pip,
// and the Minimal pack's drawn ones.
export function cardArt(cardId: string, style: CardStyle): string {
    const found = card(cardId)
    const { faces, redPips } = Packs[style.deck]
    const uniform =
        found.kind === 'suit' && found.pip !== undefined && style.uniformPips && isRed(found.suit)
            ? redPips[`${found.suit}-${shownPip(found, style)}`]
            : undefined
    const url = uniform ?? faces[cardId]
    assertExists(url, `No art for ${cardId}`)
    return url
}
