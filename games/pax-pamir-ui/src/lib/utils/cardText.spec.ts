import { describe, expect, it } from 'vitest'
import { SpecialAction, cardDefinition } from '@tabletop/pax-pamir'
import { actionText } from './cardText.js'

describe('what a special action does', () => {
    it('is told at the rank of a card, or for each star of any', () => {
        const card = cardDefinition(25)
        expect(actionText(SpecialAction.Campaign, { ...card, rank: 1 })).toContain('one unit.')
        expect(actionText(SpecialAction.Campaign, { ...card, rank: 3 })).toContain('up to 3 units.')
        expect(actionText(SpecialAction.Campaign)).toContain('a unit for each star.')
        expect(actionText(SpecialAction.CounterEspionage)).toContain('an enemy spy for each star')
    })
})
