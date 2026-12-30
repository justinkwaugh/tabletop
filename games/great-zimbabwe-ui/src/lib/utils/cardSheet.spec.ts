import { describe, expect, it } from 'vitest'
import { CraftsmanType, GodId, SpecialistId } from '@tabletop/great-zimbabwe'
import { craftsmanArt } from './art.js'
import { cardSheet, type ShownCard } from './cardSheet.js'
import { ritualFixture } from './ritualFixture.js'

function facts(card: ShownCard, state = ritualFixture().state) {
    return Object.fromEntries(cardSheet(state, card).facts.map((fact) => [fact.label, fact.text]))
}

describe('a card shown in full', () => {
    it('gives a technology card’s holder and price, then what it prints', () => {
        const { state } = ritualFixture()
        const sheet = cardSheet(state, { kind: 'technology', cardId: 'potter:1' })
        expect(sheet.holding).toBe('Held by')
        expect(sheet.holderId).toBe(state.technology('potter:1').playerId)
        expect(sheet.facts).toEqual([
            { label: 'Price', text: '3 cattle a good, paid onto this card' },
            { label: 'VR', text: '+3' },
            { label: 'Needs', text: 'Clay within 3 steps' },
            {
                label: 'Tile',
                text: '2 cattle · 2 of 3 left',
                piece: {
                    art: craftsmanArt(CraftsmanType.Potter, false),
                    width: 1,
                    height: 2,
                    count: 3,
                    left: 2
                }
            },
            { label: 'Scores', text: '1 VP for each one on the map' }
        ])
    })

    it('says when Ogun’s card gets its price', () => {
        const { state } = ritualFixture()
        const [player] = state.players
        state.technologies.push({ cardId: 'blacksmith:1', playerId: player.playerId, cattle: 0 })
        expect(facts({ kind: 'technology', cardId: 'blacksmith:1' }, state).Price).toBe(
            'Set with the first blacksmith placed'
        )
    })

    it('names the craftsman a secondary one takes a good from, and no price while unheld', () => {
        const vessel = facts({ kind: 'technology', cardId: 'vesselMaker:1' })
        expect(vessel.Needs).toBe('Clay within 3 steps, and a good from any potter')
        expect(vessel.Price).toBeUndefined()
        const sheet = cardSheet(ritualFixture().state, {
            kind: 'technology',
            cardId: 'vesselMaker:1'
        })
        expect(sheet.holderId).toBeUndefined()
    })

    it('says what a technology card cost a follower of Gu', () => {
        const { state } = ritualFixture()
        const holderId = state.technology('potter:1').playerId
        state.gods = [{ id: GodId.Gu, playerId: holderId, cattle: 0 }]
        expect(facts({ kind: 'technology', cardId: 'potter:1' }, state).VR).toBe(
            '+1 with Gu, not the printed +3'
        )
    })

    it('gives a god’s or a specialist’s VR and power, and the cattle lying on the card', () => {
        const { state } = ritualFixture()
        expect(facts({ kind: 'god', godId: GodId.Xango }).VR).toBe('−2')
        const holderId = state.technology('potter:1').playerId
        state.specialists = [{ id: SpecialistId.Builder, playerId: holderId, cattle: 4 }]
        const builder = cardSheet(state, { kind: 'specialist', id: SpecialistId.Builder })
        expect(builder.holding).toBe('Taken by')
        expect(builder.holderId).toBe(holderId)
        expect(builder.facts.map((fact) => fact.label)).toEqual(['On card', 'VR', 'Power'])
        expect(builder.facts[0].text).toBe('4 cattle, collected with the revenues')
    })
})
