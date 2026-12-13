import { describe, expect, it } from 'vitest'
import { GodId, SpecialistId } from '@tabletop/great-zimbabwe'
import { PowerSense, powerNote } from './powers.js'

const names: Record<string, string> = { a: 'Amina', s: 'Shaka' }
const shaka = { playerId: 's', nameOf: (playerId: string | undefined) => names[playerId ?? ''] }

describe('what is said of a card at work', () => {
    it('names the card and what it saved', () => {
        const note = powerNote({ godId: GodId.Anansi, playerId: 's', cattle: 4 }, shaka)
        expect(note).toMatchObject({
            key: 'god-anansi',
            name: 'Anansi',
            text: 'each good for 1 cattle, saving 4'
        })
    })

    it('says whose card the cattle go to', () => {
        const mine = powerNote({ godId: GodId.Qamata, playerId: 's', cattle: 1 }, shaka)
        expect(mine?.text).toBe('1 in hub fees to your card')
        const theirs = powerNote({ godId: GodId.Qamata, playerId: 'a', cattle: 2 }, shaka)
        expect(theirs?.text).toBe('2 in hub fees to Amina’s card')
        const plaque = powerNote({ godId: GodId.Ekwensu, playerId: 'a', cattle: 3 }, shaka)
        expect(plaque?.text).toBe('3 cattle from Amina’s plaque')
    })

    it('says what a card offers for the rest of a turn', () => {
        const builder = { specialistId: SpecialistId.Builder, playerId: 's', cattle: 2 }
        expect(powerNote(builder, shaka, PowerSense.Offered)).toMatchObject({
            key: 'specialist-builder',
            text: '2 cattle of each craftsman’s cost to your card this turn'
        })
        expect(powerNote(builder, shaka)?.text).toBe('2 cattle of the cost to your card')
    })
})
