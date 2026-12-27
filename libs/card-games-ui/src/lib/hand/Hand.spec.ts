import { describe, expect, it } from 'vitest'
import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import Hand from './Hand.svelte'

const card = createRawSnippet((cardId: () => string) => ({
    render: () => `<b>${cardId()}</b>`
}))

function shown(cardIds: string[], props: { draggable?: string[]; openCard?: string } = {}) {
    const { body } = render(Hand, {
        props: {
            cardIds,
            dealKey: 1,
            card,
            cardWidth: 100,
            width: 500,
            ondrop: async () => {},
            ...props
        }
    })
    const slots = [
        ...body.matchAll(/<div class="slot([^"]*)"[^>]*data-card="([^"]*)" style="([^"]*)"/g)
    ]
    return slots.map(([, classes, cardId, style]) => ({
        cardId,
        draggable: /\bdraggable\b/.test(classes ?? ''),
        shift: Number(/translate: ([-\de.]+)px/.exec(style ?? '')?.[1])
    }))
}

function cards(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `card-${index}`)
}

describe('Hand', () => {
    it.each([1, 13, 27])('shows %i cards in the order given', (count) => {
        const reversed = cards(count).toReversed()
        expect(shown(reversed).map((slot) => slot.cardId)).toEqual(reversed)
    })

    it('shows no cards in an empty hand', () => {
        expect(shown([])).toEqual([])
    })

    it('lets only the cards named be dragged', () => {
        const slots = shown(cards(13), { draggable: ['card-2', 'card-5'] })
        expect(slots.filter((slot) => slot.draggable).map((slot) => slot.cardId)).toEqual([
            'card-2',
            'card-5'
        ])
    })

    it('opens the card asked for by sliding the cards after it aside', () => {
        const slots = shown(cards(13), { openCard: 'card-4' })
        expect(slots[4]!.shift).toBeLessThanOrEqual(0)
        expect(slots[5]!.shift).toBeGreaterThan(0)
        expect(slots[12]!.shift).toBeCloseTo(0)
    })
})
