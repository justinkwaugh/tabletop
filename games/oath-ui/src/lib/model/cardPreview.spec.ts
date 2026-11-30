import { afterEach, describe, expect, it } from 'vitest'
import { cardPreview } from './cardPreview.svelte.js'

// Rule 4 — the goal cards are one enlarged view: open alone, closed by the next press or Escape.
describe('the goal cards in the enlarged card view', () => {
    afterEach(() => cardPreview.dismiss())

    it('opens the goal cards, which Escape and a press close as they do a card', () => {
        cardPreview.showGoalCards(null)
        expect(cardPreview.goalCards).toBe(true)
        expect(cardPreview.open).toBe(true)
        expect(cardPreview.current).toBeNull()
        cardPreview.dismiss()
        expect(cardPreview.goalCards).toBe(false)
        expect(cardPreview.open).toBe(false)
    })

    it('closes the goal cards with the control that showed them, and keeps them for any other', () => {
        const opener = {} as HTMLElement
        cardPreview.showGoalCards(opener)
        expect(cardPreview.goalCardsOpener).toBe(opener)
        cardPreview.releaseGoalCards({} as HTMLElement)
        expect(cardPreview.goalCards).toBe(true)
        cardPreview.releaseGoalCards(opener)
        expect(cardPreview.goalCards).toBe(false)
        expect(cardPreview.goalCardsOpener).toBeNull()
    })

    it('shows one view at a time: a card replaces the goal cards, and the goal cards a card', () => {
        const owner = {}
        cardPreview.toggle(owner, () => ({ cardId: 'site.plains' }))
        cardPreview.showGoalCards(null)
        expect(cardPreview.current).toBeNull()
        expect(cardPreview.goalCards).toBe(true)
        cardPreview.toggle(owner, () => ({ cardId: 'site.plains' }))
        expect(cardPreview.goalCards).toBe(false)
        expect(cardPreview.current?.cardId).toBe('site.plains')
    })
})
