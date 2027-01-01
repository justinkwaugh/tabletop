// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import WritFace from '$lib/components/pieces/WritFace.svelte'
import type { ActionBlock, ActionRow, LineRole } from '$lib/model/actionPanel.js'
import type { PanelChoice } from '$lib/model/cardFlows.js'
import ActionPanelOnTable from '$lib/testing/ActionPanelOnTable.svelte'
import BandWaitingOnTable from '$lib/testing/BandWaitingOnTable.svelte'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import SpokenLine from './table/SpokenLine.svelte'

const paint = {
    fill: 'var(--feudum-map-ink)',
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: "Bram's"
}
const pointer = {
    pointAtRow: () => {},
    leaveRow: () => {},
    toggleRowPreview: () => {},
    isRowPointedAt: () => false
}
const nothing = () => {}

function markupOf(...blocks: readonly ActionBlock[]) {
    return render(ActionPanelOnTable, { props: { view: { blocks }, pointer } }).body
}

function aRow(label: string, more: Partial<PanelChoice> = {}): ActionRow {
    return { choice: { label, picked: false, ...more }, press: nothing }
}

function rowsBlock(name: string, rows: readonly ActionRow[], heading?: string): ActionBlock {
    return { kind: 'rows', name, rows, ...(heading ? { heading } : {}) }
}

function textOf(markup: string, attribute: string): string | undefined {
    const match = new RegExp(`<[a-z]+[^>]*${attribute}[^>]*>(.*?)</(p|button|span)>`, 's').exec(
        markup
    )
    return match?.[1].replace(/<!--.*?-->|<[^>]+>/gs, '').trim()
}

function untitled(markup: string): string {
    return markup.replace(/<title>.*?<\/title>/gs, '')
}

describe('R-X the lines of the panel', () => {
    it.each<readonly [LineRole, string]>([
        ['flow', 'data-flow-line'],
        ['note', 'data-note-line'],
        ['refusal', 'data-refusal-line']
    ])('a %s line stands in its own place with its text', (role, attribute) => {
        expect(textOf(markupOf({ kind: 'line', role, text: 'The words' }), attribute)).toBe(
            'The words'
        )
    })

    it('the spoken lines are a screen reader’s alone: one polite line, out of sight, reads them all, and the panel draws none', () => {
        const blocks: readonly ActionBlock[] = [
            { kind: 'line', role: 'spoken', text: 'Waiting on Ben.' },
            { kind: 'line', role: 'flow', text: 'A step' },
            { kind: 'line', role: 'spoken', text: 'Cyd forfeited Move' }
        ]
        expect(markupOf(...blocks)).not.toMatch(/Waiting on|forfeited/)
        const spoken = render(SpokenLine, { props: { view: { blocks } } }).body
        expect(textOf(spoken, 'data-spoken-line')).toBe('Waiting on Ben. Cyd forfeited Move')
        expect(spoken).toMatch(/class="sr-only[ "]/)
        expect(spoken).toContain('aria-live="polite"')
    })

    it('the spoken line stands with no words too, so a screen reader hears the next ones', () => {
        const spoken = render(SpokenLine, { props: { view: { blocks: [] } } }).body
        expect(textOf(spoken, 'data-spoken-line')).toBe('')
        expect(spoken).toContain('aria-live="polite"')
    })
})

describe('R-X.3 the rows of the panel', () => {
    const lit = aRow('Move', { lights: () => [] })
    const plain = aRow('Forfeit')

    it('a row with lights has its touch preview; one without has none', () => {
        const markup = markupOf(rowsBlock('modes', [lit, plain]))
        expect(markup).toContain('data-preview="Move"')
        expect(markup).toContain('aria-label="Show on board: Move"')
        expect(markup).not.toContain('data-preview="Forfeit"')
    })

    it('the touch preview says on its face what it does, not only to a screen reader', () => {
        const markup = markupOf(rowsBlock('modes', [lit]))
        expect(textOf(markup, 'label-wide')).toBe('Show on board')
        expect(textOf(markup, 'label-narrow')).toBe('On board')
    })

    it('a dimmed row says so and stays pressable', () => {
        const markup = markupOf(rowsBlock('goods', [aRow('Sulfur', { spent: true })]))
        expect(markup).toContain('aria-disabled="true"')
        expect(markup).not.toMatch(/<button[^>]*\bdisabled\b(?!=")/)
    })

    it('R-3.11 a cost and a threat are rose, anything else is the accent', () => {
        const markup = markupOf(
            rowsBlock('flow', [
                aRow('A', { note: { kind: 'cost', label: '1 food' } }),
                aRow('B', { note: { kind: 'threat', label: '3 vs 4' } }),
                aRow('C', { note: { kind: 'role', label: 'squire' } })
            ])
        )
        expect(markup).toMatch(/text-feudum-danger" data-note="cost"/)
        expect(markup).toMatch(/text-feudum-danger" data-note="threat"/)
        expect(markup).toMatch(/text-feudum-accent" data-note="role"/)
    })

    it('R-4.5 a guild choice is its die: the badge gives the rank, the caption the guild, the label the name', () => {
        const markup = markupOf(
            rowsBlock('characters', [
                {
                    choice: { label: 'Farmer, journeyman', picked: true },
                    press: nothing,
                    art: { kind: 'die', guild: 'farmer', rank: 'journeyman' }
                }
            ])
        )
        expect(markup).toContain('aria-label="Farmer, journeyman"')
        expect(markup).toContain('title="Farmer, journeyman"')
        expect(markup).toContain('data-die="farmer"')
        expect(textOf(markup, 'data-badge')).toBe('J')
        expect(textOf(markup, 'data-die-caption')).toBe('Farmer')
        expect(markup).toContain('aria-pressed="true"')
        expect(markup.replace(/"[^"]*"/g, '')).not.toContain('journeyman')
        expect(markup).not.toContain('data-pawn')
    })

    it.each([
        ['master', 'M'],
        ['apprentice', 'A'],
        ['none', '–']
    ] as const)('R-4.5 a die badged %s reads %s', (rank, badge) => {
        const markup = markupOf(
            rowsBlock('characters', [
                {
                    choice: { label: 'Knight', picked: false },
                    press: nothing,
                    art: { kind: 'die', guild: 'knight', rank }
                }
            ])
        )
        expect(textOf(markup, 'data-badge')).toBe(badge)
        expect(/class="badge[^"]*\bnone\b/.test(markup)).toBe(rank === 'none')
    })

    it('a guild that gives no rank of its own has a die without a badge', () => {
        const markup = markupOf(
            rowsBlock('guilds', [
                {
                    choice: { label: 'Monk', picked: false },
                    press: nothing,
                    art: { kind: 'die', guild: 'monk' }
                }
            ])
        )
        expect(markup).toContain('data-die="monk"')
        expect(markup).not.toContain('data-badge')
    })

    it("R-3.13 a block's heading stands before its rows: the attack's saltpeter count", () => {
        const markup = markupOf(rowsBlock('saltpeter', [aRow('Add')], 'Saltpeter 2'))
        const rowsAt = markup.indexOf('data-rows="saltpeter"')
        const headingAt = markup.indexOf('>Saltpeter 2</span>')
        expect(rowsAt).toBeGreaterThan(-1)
        expect(headingAt).toBeGreaterThan(rowsAt)
        expect(markup.indexOf('Add', rowsAt)).toBeGreaterThan(headingAt)
    })

    it('S1 R-1.4.8 the good and the character stand in their rows as pieces', () => {
        const markup = markupOf(
            rowsBlock('goods', [{ ...aRow('Iron'), art: { kind: 'good', good: 'iron' } }]),
            rowsBlock('characters', [
                {
                    ...aRow('Noble', { note: { kind: 'role', label: 'knight' } }),
                    art: { kind: 'pawn', character: 'noble', paint }
                }
            ])
        )
        expect(markup).toContain('aria-label="iron"')
        expect(markup).toContain(`aria-label="Bram's noble pawn"`)
    })

    it("R-4.3 a held tile stands in its row as its art, its name kept as the row's name", () => {
        const markup = markupOf(
            rowsBlock('covers', [
                {
                    ...aRow('Badlands I tile: food', { shown: 'for food' }),
                    art: {
                        kind: 'tile',
                        name: 'Badlands I',
                        epoch: 1,
                        region: 'badlands',
                        landscape: 'orchard'
                    }
                }
            ])
        )
        expect(markup).toContain('aria-label="Badlands I tile: food"')
        expect(markup).toContain('aria-label="orchard"')
        expect(markup).toContain('<span class="beside-art">for food</span>')
        expect(markup).not.toContain('>Badlands I')
    })
})

describe('Contract, Playing a card: the hand stands at the bottom, not in the panel', () => {
    it('the hand line draws no card, and nothing at all while it holds nothing', () => {
        const markup = markupOf({ kind: 'hand-line' })
        expect(markup).not.toContain('data-hand-line')
        expect(markup).not.toContain('data-hand-card')
        expect(markup).not.toContain('data-played-slot')
    })
})

describe('R-3.2 the picked card’s tray', () => {
    const hand: ActionBlock = { kind: 'hand-line', card: 'Improve' }
    const tray = markupOf(
        hand,
        { kind: 'line', role: 'flow', text: 'Pick a place you rule.', stands: 'tray' },
        {
            kind: 'rows',
            name: 'modes',
            stands: 'tray',
            rows: [
                aRow('Improve', { picked: true }),
                aRow('Tend Landscape · 1 wood', {
                    shown: 'Tend Landscape',
                    cost: { kind: 'good', good: 'wood', count: 1 }
                })
            ]
        },
        { kind: 'primary', label: 'Improve', send: nothing, stands: 'tray' }
    )
    const at = (text: string) => tray.indexOf(text)

    it('Contract, Playing a card: heads the hand line under the played card’s name', () => {
        expect(at('data-hand-line')).toBeLessThan(at('data-card-tray'))
        expect(tray).toContain('aria-label="Improve: what the card does"')
        expect(tray).not.toContain('data-hand-card')
    })

    it('holds the line, the modes, then the send; Forfeit stands on the played card instead', () => {
        const order = ['Pick a place you rule.', 'data-rows="modes"', 'data-primary']
        const places = order.map(at)
        expect(places.every((place) => place > at('data-card-tray'))).toBe(true)
        expect([...places].sort((a, b) => a - b)).toEqual(places)
        expect(tray).not.toContain('Forfeit')
    })

    it('R-3.4 a special shows its cost of one good as the good alone, its full words its accessible name', () => {
        const special = tray.slice(at('data-row="Tend Landscape · 1 wood"'))
        expect(special).toContain('aria-label="Tend Landscape · 1 wood"')
        expect(special).toContain('aria-label="wood"')
        const cost = special.slice(special.indexOf('data-cost'), special.indexOf('</button>'))
        expect(cost.replace(/<!--.*?-->|<[^>]+>/gs, '')).not.toMatch(/\d/)
        expect(special).not.toContain('data-reason')
    })
})

describe('Contract, Pick conventions: art first, words second', () => {
    it('an at-will chip is its piece and its count; its words stay its accessible name', () => {
        const markup = markupOf(
            rowsBlock('at-will', [
                { ...aRow('Writs 1', { shown: '1' }), art: { kind: 'writ-back' } },
                { ...aRow('Immunity 1', { shown: '1' }), art: { kind: 'seal' } },
                { ...aRow('Vessels 2', { shown: '2' }), art: { kind: 'vessel', vessel: 'ship' } }
            ])
        )
        expect(markup).toContain('aria-label="Writs 1"')
        expect(markup).toContain('aria-label="Writ back"')
        expect(markup).toContain('aria-label="king\'s seal"')
        expect(markup).toContain('aria-label="ship"')
        expect(textOf(untitled(markup), 'data-row="Writs 1"')).toBe('1')
    })

    it('R-3.9-H1 a disc choice is the disc with its back peeking behind it, captioned by the back', () => {
        const markup = markupOf(
            rowsBlock('discs', [
                {
                    ...aRow('Town disc, back: farm', { shown: 'back: farm' }),
                    art: { kind: 'disc', location: 'town', back: 'farm' }
                }
            ])
        )
        const choice = markup.slice(markup.indexOf('data-row="Town disc, back: farm"'))
        expect(choice).toContain('aria-label="Town disc, back: farm"')
        expect(choice).toContain('data-disc-back="farm"')
        expect(choice.indexOf('aria-label="farm"')).toBeLessThan(
            choice.indexOf('aria-label="town"')
        )
        const words = untitled(choice.slice(choice.indexOf('>') + 1))
            .replace(/<!--.*?-->|<[^>]+>/gs, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        expect(words).toBe('back: farm')
    })
})

describe('R-X.2 the primary', () => {
    it('S8 reads what it sends, and is drawn only to be pressed: never dimmed or disabled', () => {
        const on = markupOf({
            kind: 'primary',
            label: "Long live the king · can't be undone",
            send: nothing
        })
        expect(textOf(on, 'data-primary')).toBe("Long live the king · can't be undone")
        expect(on).not.toMatch(/<button[^>]*\bdisabled\b/)
        expect(on).not.toContain('opacity-50')
    })
})

describe('R-4.4 the writ rows of a seat and of those watching', () => {
    it('S18 the drawn count stands as that many backs, naming no writ', () => {
        const backs = markupOf({ kind: 'backs', count: 2 })
        const back = render(WritFace, { props: { faceShown: false, width: 48 } }).body
        const svg = back.slice(back.indexOf('<svg'), back.indexOf('</svg>'))
        expect(backs).toContain('data-writ-backs="2"')
        expect(backs.split(svg).length - 1).toBe(2)
    })
})

describe('the send when nothing is left (contract: Pick conventions)', () => {
    it('a send with nothing left to decide is drawn highlighted; any other is not', () => {
        const ready = markupOf({
            kind: 'primary',
            label: 'Move · 1 step',
            send: nothing,
            ready: true
        })
        expect(ready).toContain('data-ready')
        expect(markupOf({ kind: 'primary', label: 'Move · 1 step', send: nothing })).not.toContain(
            'data-ready'
        )
    })
})

describe('waiting chips (contract: Watching)', () => {
    it('each seat waited on is its own chip, so the state change can fade it out alone; no local ease; ringed in play', async () => {
        const host = new FeudumHost(3)
        const session = await host.openSeat('p1')
        const on = ['p2', 'p3']
        const drawn = (ring: boolean) =>
            render(BandWaitingOnTable, { props: { session, on, ring } }).body
        const [plain, ringed] = [drawn(false), drawn(true)]
        host.close()
        const seats = [...plain.matchAll(/data-waiting-seat="([^"]+)"/g)].map(([, name]) => name)
        expect(seats).toEqual(on.map((playerId) => session.getPlayerName(playerId)))
        expect(plain).not.toContain('transition-colors')
        expect(plain).not.toContain('ring-feudum-accent')
        expect(ringed.match(/ring-feudum-accent/g)).toHaveLength(2)
    })
})
