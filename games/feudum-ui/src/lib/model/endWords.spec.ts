import { describe, expect, it } from 'vitest'
import type { EndRecord } from './endRun.svelte.js'
import { endWords } from './endWords.js'

const none = { sets: 0, outposts: 0, farms: 0, towns: 0, feudums: 0, vp: 0 }
const nameOf = (playerId: string) => ({ ana: 'Ana', bram: 'Bram' })[playerId] ?? playerId

const Record: EndRecord = {
    sheet: [
        {
            playerId: 'ana',
            voyage: { vp: 5 },
            largeEmpire: none,
            shillings: { held: 7, vp: 2 },
            charters: [{ writId: 'writ.charter.sulfur-barrel', vp: 5 }],
            total: 12,
            score: 60
        },
        {
            playerId: 'bram',
            voyage: { vp: 3 },
            largeEmpire: none,
            shillings: { held: 2, vp: 0 },
            charters: [],
            total: 3,
            score: 60
        }
    ],
    winners: ['ana']
}

describe('R-6.2 the final scores in words', () => {
    it('each stage that pays, in the order it is scored, with its seats’ vp, then the winner', () => {
        expect(endWords(Record, undefined, nameOf)).toEqual([
            'Voyage: Ana +5, Bram +3.',
            'Shillings: Ana +2.',
            expect.stringMatching(/^Charters: Ana \+5 \(.+ \+5\)\.$/),
            'Winner: Ana.'
        ])
    })

    it('R-4.4.3 every charter turned up by its name, one that pays nothing as well', () => {
        const [ana, bram] = Record.sheet
        const southern = { writId: 'writ.charter.southern-kingdom', vp: 5 } as const
        const central = { writId: 'writ.charter.central-kingdom', vp: 0 } as const
        const sheet = [
            { ...ana, charters: [...ana.charters, southern] },
            { ...bram, charters: [central] }
        ]
        expect(endWords({ ...Record, sheet }, undefined, nameOf)[2]).toMatch(
            /^Charters: Ana \+10 \(.+ \+5, .+ \+5\); Bram 0 \(.+ 0\)\.$/
        )
    })

    it('R-6.3 the barrels before the winners they leave', () => {
        const barrelTieBreak = [
            { playerId: 'ana', barrel: 2 },
            { playerId: 'bram', barrel: 2 }
        ]
        const shared = { ...Record, winners: ['ana', 'bram'], barrelTieBreak }
        const tie = { broken: false, shared: true, seats: barrelTieBreak }
        expect(endWords(shared, tie, nameOf).slice(-2)).toEqual([
            'Tie · shared win.',
            'Winners: Ana, Bram.'
        ])
    })
})
