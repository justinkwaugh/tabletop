import { describe, expect, it } from 'vitest'
import { ActionCards, Charters, GuildById, GuildIds, Mandates, RoyalWrits } from '@tabletop/feudum'
import { RulesNotes, rulesNoteOf } from './rulesText.js'
import { assertExists } from '@tabletop/common'

const paint = { fill: '#336699', ink: '#000', edge: '#000', owner: "Ana's" }

const NotedIds: readonly string[] = [
    ...ActionCards.map(({ id }) => id),
    ...RoyalWrits.map(({ id }) => id),
    ...GuildIds.map((guild) => `guild.${guild}`)
]

/** The data's own wording, which is the rulebook's: no note repeats it. */
const PrintedWording: readonly string[] = [
    ...ActionCards.flatMap(({ regularAction, special }) => [regularAction, special.effect]),
    ...Charters.map(({ text }) => text),
    ...Mandates.flatMap((mandate) =>
        mandate.kind === 'turn-in' ? mandate.alternatives.map(({ text }) => text) : [mandate.text]
    )
]

const lines = (id: string) => {
    const note = RulesNotes[id]
    assertExists(note, `${id} has a note`)
    return note.lines
}

describe('the rules beside an enlarged piece (contract: Card preview)', () => {
    it('R-3.5, R-4.4, R-4.6 every card, writ and guild that can be read face up has a note', () => {
        expect(NotedIds).toHaveLength(ActionCards.length + RoyalWrits.length + GuildIds.length)
        for (const id of NotedIds) {
            const note = RulesNotes[id]
            assertExists(note, id)
            expect(note.title, id).toBeTruthy()
            expect(note.lines.length, id).toBeGreaterThan(0)
            for (const { term, text } of note.lines) {
                expect(term.trim(), id).not.toBe('')
                expect(text.trim(), id).not.toBe('')
            }
        }
    })

    it('holds a note for nothing else', () => {
        expect(new Set(Object.keys(RulesNotes))).toEqual(new Set(NotedIds))
    })

    it('R-7 no note repeats the printed wording the data holds', () => {
        for (const id of NotedIds) {
            for (const { text } of lines(id)) {
                for (const printed of PrintedWording) {
                    expect(text.toLowerCase(), id).not.toContain(printed.toLowerCase())
                }
            }
        }
    })

    it('R-3.4, R-3.15 a card reads as repeatable exactly where it carries the x2', () => {
        for (const card of ActionCards) {
            const repeat = lines(card.id).find(({ term }) => term === 'Repeat')?.text ?? ''
            if (card.symbols.replay === 'x2') {
                expect(repeat, card.id).toMatch(/may play it again/)
            } else if (card.symbols.replay === 'crossed-x2') {
                expect(repeat, card.id).toMatch(/^Neither/)
            } else {
                expect(repeat, card.id).toBe('')
            }
        }
    })

    it('R-3.13.1 a card says it may not be the last exactly where it carries the sign, for either use', () => {
        for (const card of ActionCards) {
            const last = lines(card.id).filter(({ text }) => /last card/.test(text))
            expect(last.map(({ term }) => term)).toEqual(card.symbols.notLast ? ['Last card'] : [])
            if (card.symbols.notLast) {
                expect(last[0]?.text).toMatch(/^Neither/)
            }
        }
    })

    it('R-3.7, R-3.8, R-3.9, R-3.12, R-3.13 a card says what is a choice, and what is kept from it', () => {
        const said = (id: string, term: string) =>
            lines(id).find((line) => line.term === term)?.text ?? ''
        expect(said('card.action.influence', 'Action')).toMatch(/^You may/)
        expect(said('card.action.influence', 'Money is Influence')).toMatch(
            /one Merchant pawn .* you may pay 1 shilling/
        )
        expect(said('card.action.move', 'Action')).toMatch(
            /not from a farm you rule or a landscape your serf tends/
        )
        expect(said('card.action.move', 'Godspeed')).toMatch(/may take .* moved or not/)
        expect(said('card.action.improve', 'Action')).toMatch(/still to come.* score nothing/)
        expect(said('card.action.tax', 'Reinforcements')).toMatch(/you may also/)
        expect(said('card.action.conquer', 'Action')).toMatch(/you may take military service/)
    })

    it('R-3.5 a card names its special ability by its printed title', () => {
        for (const card of ActionCards) {
            expect(lines(card.id).map(({ term }) => term)).toContain(card.special.name)
        }
    })

    it('R-4.6 a guild reads its trade, its pull and its push', () => {
        for (const guild of GuildIds) {
            const note = RulesNotes[`guild.${guild}`]
            expect(note?.title).toBe(`${GuildById[guild].name} Guild`)
            expect(note?.lines.map(({ term }) => term.split(' ')[0])).toEqual([
                'Trade',
                'Pull',
                'Push'
            ])
        }
    })

    it("R-4.6-H2 a bead draw reads as the game's random pick, never an opponent's hands", () => {
        const draws = [
            ['guild.farmer', 'Pull'],
            ['guild.monk', 'Trade'],
            ['guild.monk', 'Push']
        ] as const
        for (const [id, term] of draws) {
            const line = lines(id).find((each) => each.term.startsWith(term))
            expect(line?.text, `${id} ${term}`).toMatch(/at random/)
            expect(line?.text, `${id} ${term}`).not.toMatch(/opponent|each hand|you pick/)
        }
    })

    it('R-4.4.2 a mandate is named by its kind, with no number of the deck', () => {
        for (const { id } of Mandates) {
            expect(RulesNotes[id]?.title).toBe('Mandate')
        }
    })

    it('R-6.2-H1 a kingdom charter says how it scores; what each number pays, and its spaces’ names, to a screen reader alone', () => {
        for (const charter of Charters) {
            if (charter.kind === 'kingdom') {
                const [first, ...others] = lines(charter.id)
                assertExists(first, `${charter.id} reads its scores`)
                expect(others).toEqual([])
                expect(first.text).toBe(
                    'Rule the ringed spaces. Scores at the end, with a king’s seal.'
                )
                expect(first.spoken).toContain(charter.vpByLocationsRuled.join(' / '))
                expect(first.spoken?.match(/the \w+ \w+ from the left/g)).toHaveLength(
                    charter.spaces.length
                )
            }
        }
    })

    it('R-3.5, R-4.4.4, R-5.1 a back, a tile and a bead read none; a card and a writ their own', () => {
        expect(rulesNoteOf({ kind: 'card', faceShown: false, paint })).toBeUndefined()
        expect(rulesNoteOf({ kind: 'card', faceShown: false, card: 'tax', paint })).toBeUndefined()
        expect(rulesNoteOf({ kind: 'card', faceShown: true, card: 'tax', paint })?.title).toBe(
            'Tax'
        )
        expect(rulesNoteOf({ kind: 'writ', faceShown: false })).toBeUndefined()
        expect(
            rulesNoteOf({ kind: 'writ', faceShown: true, writId: 'writ.mandate.6' })?.title
        ).toBe('Mandate')
        expect(rulesNoteOf({ kind: 'tile', faceShown: true, epoch: 1 })).toBeUndefined()
        expect(rulesNoteOf({ kind: 'bead', faceShown: true, beadValue: 2 })).toBeUndefined()
    })
})
