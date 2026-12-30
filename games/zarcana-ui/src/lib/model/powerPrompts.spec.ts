import { describe, expect, it } from 'vitest'
import { boardPrompt } from '@tabletop/card-territory-ui'
import { Power, type PowerUse, UseKind } from '@tabletop/zarcana'
import { howPrompt, promptsFor } from './powerPrompts.js'

const PYRAMIDS = { pyramids: true, territories: false }
const TERRITORIES = { pyramids: false, territories: true }
const BOTH = { pyramids: true, territories: true }

const asked = (power: Power, marked: Parameters<typeof boardPrompt>[1], minionFirst = false) =>
    boardPrompt(promptsFor(power, minionFirst), marked)

const attack: PowerUse = { kind: UseKind.Attack, minionId: 0, pieceId: 20 }
const attackCard: PowerUse = { kind: UseKind.AttackCard, minionId: 0 }

describe("what Zarcana's powers ask", () => {
    it('the Moon, for the territory under a minion', () => {
        expect(asked(Power.Moon, TERRITORIES)).toBe('send the territory a minion stands on')
    })

    it('the Sun, for where a card goes before which', () => {
        expect(asked(Power.Sun, TERRITORIES)).toBe('lay a card where a minion targets')
        expect(asked(Power.Sun, TERRITORIES, true)).toBe('lay a card where your minion targets')
    })

    it('a sword and the Emperor, for all that is marked', () => {
        const either = 'shrink a pyramid or destroy an empty territory'
        expect(asked(Power.Sword, BOTH)).toBe(either)
        expect(asked(Power.Emperor, BOTH)).toBe(either)
        expect(asked(Power.Emperor, PYRAMIDS)).toBe('shrink a pyramid')
        expect(asked(Power.Sword, { ...BOTH, lowestPyramids: true })).toBe(
            'destroy a pyramid or an empty territory'
        )
        expect(asked(Power.Tower, BOTH)).toBe('shrink a pyramid or destroy a territory')
        expect(asked(Power.Tower, { ...BOTH, lowestPyramids: true })).toBe(
            'destroy a pyramid or a territory'
        )
    })
})

describe('what to do to a target', () => {
    const asks = promptsFor(Power.Tower, false)

    it('is how far to shrink it, or which of two things to strike', () => {
        expect(howPrompt(asks, [attack, attack])).toBe('choose how far to shrink it')
        expect(howPrompt(asks, [attack, attackCard])).toBe('choose what to do')
    })

    it('is left to the buttons for the Hierophant', () => {
        const convert: PowerUse = { ...attack, kind: UseKind.Convert, size: 1 }
        expect(howPrompt(promptsFor(Power.Hierophant, false), [convert])).toBe('')
    })
})
