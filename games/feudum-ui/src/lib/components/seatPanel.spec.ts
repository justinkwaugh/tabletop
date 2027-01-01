// @vitest-environment node
import { buildFeudum, giveSeal, giveTile, holdWrit } from '@tabletop/feudum/testing'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import {
    ActionCards,
    cardOf,
    Charters,
    Goods,
    HydratedFeudumGameState,
    MachineState,
    Mandates,
    RegionTiles,
    type ActionCardKind,
    type WritId
} from '@tabletop/feudum'
import { scoreShade } from '$lib/model/scoreShade.js'
import { seatOrder, seatPanelOf, withCardEnded, type SeatPanelView } from '$lib/model/seatPanel.js'
import { writName } from '$lib/model/writLabels.js'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { emptySpace, giveBead, ruleTown } from '$lib/testing/turnTable.js'
import { fillBarrel } from '$lib/testing/followUpTable.js'
import SeatPanelOnTable from '$lib/testing/SeatPanelOnTable.svelte'
import { CrownPath } from '$lib/utils/pieceShapes.js'
import SeatLine from './seat/SeatLine.svelte'
import SeatPanel from './seat/SeatPanel.svelte'
import { assertExists, GameResult } from '@tabletop/common'
import { nameOf } from '$lib/testing/fakePaint.js'
import { plainText } from '$lib/testing/markupReads.js'

const paint = {
    fill: 'var(--feudum-map-ink)',
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: "Bram's"
}
const Owner = 'p2'
const Other = 'p1'
const Played = 'move'
const HiddenCards: readonly ActionCardKind[] = ['tax', 'conquer']
const OtherHiddenCards: readonly ActionCardKind[] = ['harvest', 'improve']
const [HeldWrit, OtherHeldWrit] = Mandates
const [SealedWrit, OtherSealedWrit] = Charters

/** Every field a Local game or Host View holds: the perspective alone may hide them. */
function fullTable(
    hand: readonly ActionCardKind[] = HiddenCards,
    writ: WritId = HeldWrit.id,
    sealed: WritId = SealedWrit.id
): HydratedFeudumGameState {
    const host = new FeudumHost(3)
    host.edit((state) => {
        const player = state.getPlayerState(Owner)
        holdWrit(state, Owner, writ)
        holdWrit(state, Owner, sealed)
        player.writs = [writ]
        player.sealedCharters = [sealed]
        player.sealedCharterCount = 1
        player.deckKnowledge = [
            { slot: 40, writId: Mandates[5].id },
            { slot: 41, writId: Mandates[6].id }
        ]
        player.hand = [...hand]
        player.handCount = hand.length
        player.played = [{ kind: Played, use: 'regular' }]
        player.pouch = undefined
    })
    return new HydratedFeudumGameState(structuredClone(host.state))
}

function viewOf(
    state: HydratedFeudumGameState,
    viewerId: string | undefined,
    playerId = Owner,
    hostView = false,
    handOnDesk = false
): SeatPanelView {
    return seatPanelOf({ state, playerId, viewerId, hostView, nameOf, handOnDesk })
}

function markupOf(view: SeatPanelView): string {
    return render(SeatPanelOnTable, { props: { view, paint } }).body
}

function bandOf(markup: string): string {
    const band = /<span[^>]*data-seat-band[\s\S]*?<\/button>/.exec(markup)?.[0]
    assertExists(band, 'The panel draws its band')
    return band
}

describe('Seat panel: others see no hidden thing (S57, S58)', () => {
    describe('what the derivation returns for another seat', () => {
        const view = viewOf(fullTable(), Other)
        const held = JSON.stringify(view)

        it('R-3.1, R-5.1 hand backs with a count; no face, and no set-aside, of an unplayed card', () => {
            expect(view.cards.handCount).toBe(HiddenCards.length)
            expect(view.cards.handFaces).toEqual([])
            for (const kind of ActionCards.map((card) => card.kind).filter((k) => k !== Played)) {
                expect(JSON.stringify(view.cards)).not.toContain(`"${kind}"`)
            }
        })

        it('R-3.2 cards played stand face up for all', () => {
            expect(view.cards.played).toMatchObject([{ kind: Played, mark: 'regular' }])
        })

        it('R-4.4.4 writs and sealed charters as counted backs; no writ id anywhere', () => {
            expect(view.writs).toMatchObject({
                backs: 1,
                sealedBacks: 1,
                faces: [],
                sealedFaces: []
            })
            expect(held).not.toContain('writ.')
            expect(held).not.toContain(HeldWrit.id)
            expect(held).not.toContain(SealedWrit.id)
        })

        it('R-4.4.1 no deck knowledge, not even a count', () => {
            expect(view.writs.deckNote).toBeUndefined()
            expect(held).not.toContain('under the deck')
            expect(held).not.toContain('"slot"')
        })

        it('R-5.1 a spectator reads what another seat reads; only its look differs (Seat panel)', () => {
            expect({ ...viewOf(fullTable(), undefined), other: true }).toEqual(view)
        })
    })

    it('R-5.1 Change every hidden field a seat holds: nothing changes for another seat, in the derivation or the DOM', () => {
        const first = viewOf(fullTable(), Other)
        const changed = fullTable(OtherHiddenCards, OtherHeldWrit.id, OtherSealedWrit.id)
        changed.getPlayerState(Owner).deckKnowledge = []

        expect(viewOf(changed, Other)).toEqual(first)
        expect(markupOf(viewOf(changed, Other))).toBe(markupOf(first))
    })

    it('R-5.1 The same change does reach the seat itself, so the check above can fail', () => {
        const changed = fullTable(OtherHiddenCards, OtherHeldWrit.id, OtherSealedWrit.id)
        expect(markupOf(viewOf(changed, Owner))).not.toBe(markupOf(viewOf(fullTable(), Owner)))
    })

    describe('what the rendered DOM holds for another seat', () => {
        const markup = markupOf(viewOf(fullTable(), Other))

        it('R-3.1, R-5.1 backs with their count; no hidden card, and nothing named set-aside', () => {
            expect(bandOf(markup)).toContain('data-hand-backs="2"')
            expect(bandOf(markup)).toContain('aria-label="2 in hand"')
            expect(markup).toContain(`data-seat-card="${Played}"`)
            for (const kind of HiddenCards) {
                const card = ActionCards.find((one) => one.kind === kind)
                assertExists(card, 'R-3.5 Each kind has its card')
                expect(markup).not.toContain(`data-seat-card="${kind}"`)
                expect(markup).not.toContain(card.printedName)
                expect(markup).not.toContain(`card.action.${kind}`)
            }
            expect(markup).not.toContain('data-set-aside')
            expect(markup).not.toContain('set aside')
        })

        it('R-4.4.4 no writ name, id or art; one crowned writ back stands for each kind, with the count', () => {
            expect(markup).not.toContain('data-writ-face')
            for (const { id } of [HeldWrit, SealedWrit]) {
                expect(markup).not.toContain(id)
                expect(markup).not.toContain(writName(id))
            }
            expect(markup.match(/data-writ-back/g)).toHaveLength(2)
            expect(markup.match(/data-writ-back="sealed"/g)).toHaveLength(1)
        })

        it('R-4.4.1 no deck note', () => {
            expect(markup).not.toContain('under the deck')
            expect(markup).not.toContain('data-deck-note')
        })
    })
})

describe('Seat panel: the seat itself and Host View (S57)', () => {
    const state = fullTable()

    it("R-3.1, R-5.1 The owner's panel says how many cards are in hand while the desk shows them", () => {
        const { cards } = viewOf(state, Owner, Owner, false, true)
        expect(cards).toMatchObject({
            handFaces: [],
            handCount: 2
        })
        const markup = markupOf(viewOf(state, Owner, Owner, false, true))
        expect(bandOf(markup)).toContain('data-hand-backs="2"')
        expect(bandOf(markup)).toContain('aria-label="2 in hand"')
        expect(markup).toContain(`data-seat-card="${Played}"`)
        for (const kind of HiddenCards) {
            expect(markup).not.toContain(`data-seat-card="${kind}"`)
        }
        expect(markup).not.toContain('data-set-aside')
    })

    it('R-4.4.3, R-4.4.4 The owner sees writ faces, sealed charters dimmed and marked, and the note', () => {
        const { writs } = viewOf(state, Owner)
        expect(writs).toMatchObject({
            backs: 0,
            sealedBacks: 0,
            faces: [HeldWrit.id],
            sealedFaces: [SealedWrit.id],
            deckNote: 'you know 2 under the deck'
        })
        const markup = markupOf(viewOf(state, Owner))
        expect(markup).toContain(`data-writ-face="${HeldWrit.id}"`)
        expect(markup).toContain(`data-writ-face="${SealedWrit.id}"`)
        expect(markup).toContain('data-writ-sealed')
        expect(markup).toContain('data-deck-note="you know 2 under the deck"')
        expect(markup).toContain('title="you know 2 under the deck"')
    })

    it('S57 In Host View the faces show; the note stays the owner\'s, since it says "you"', () => {
        const view = viewOf(state, Other, Owner, true)
        expect(view.cards.handFaces.map(({ kind }) => kind)).toEqual(HiddenCards)
        const markup = markupOf(view)
        for (const kind of HiddenCards) {
            expect(markup).toContain(`data-seat-card="${kind}"`)
        }
        expect(markup).not.toContain('data-set-aside')
        expect(view.writs.faces).toEqual([HeldWrit.id])
        expect(view.writs.sealedFaces).toEqual([SealedWrit.id])
        expect(view.writs.deckNote).toBeUndefined()
    })

    it("R-3.1 Before a hand is chosen the owner's panel holds no face, and the band counts none", () => {
        const host = new FeudumHost(3)
        const fresh = new HydratedFeudumGameState(structuredClone(host.state))
        expect(viewOf(fresh, Owner).cards).toMatchObject({ handFaces: [], handCount: 0 })
        expect(viewOf(fresh, Other).cards).toMatchObject({ handFaces: [], handCount: 0 })
    })
})

/** R-3.1-H1 Whether a seat has finalised is told by its pouch's lock, never by its band. */
describe('Seat panel: the band shows the score and the public hand count alone', () => {
    type Edit = (state: HydratedFeudumGameState) => void

    function choosing(edit: Edit = () => {}): HydratedFeudumGameState {
        const state = new HydratedFeudumGameState(structuredClone(new FeudumHost(3).state))
        state.flow.selection = { finalised: [] }
        edit(state)
        return state
    }

    const Final: Edit = (state) => {
        state.flow.selection = { finalised: [Owner] }
        state.getPlayerState(Owner).hand = ['tax', 'conquer', 'move', 'harvest']
    }
    const Hands: readonly { readonly name: string; readonly edit: Edit }[] = [
        { name: 'has finalised its hand', edit: Final },
        {
            name: 'has finalised five cards and committed a pouch good',
            edit: (state) => {
                Final(state)
                state.getPlayerState(Owner).hand?.push('guild')
                state.getPlayerState(Owner).committedPouch = 'saltpeter'
            }
        }
    ]
    const band = (state: HydratedFeudumGameState, viewer: string | undefined, host = false) =>
        bandOf(markupOf(viewOf(state, viewer, Owner, host)))

    it.each(Hands)('R-3.1, R-5.1 to another seat it is the same once a seat $name', ({ edit }) => {
        expect(band(choosing(edit), Other)).toBe(band(choosing(), Other))
    })

    it('R-3.1 it is the same while the seat decides: the ring is its ribbon’s', () => {
        const view = viewOf(choosing(), Other)
        const deciding = (is: boolean) =>
            bandOf(markupOf({ ...view, ribbon: { ...view.ribbon, deciding: is } }))
        expect(deciding(true)).toBe(deciding(false))
    })

    it.each(Hands)('R-5.1 nor does it tell in Host View, or to a watcher: $name', ({ edit }) => {
        expect(band(choosing(edit), Other, true)).toBe(band(choosing(), Other, true))
        expect(band(choosing(edit), undefined)).toBe(band(choosing(), undefined))
    })

    it('S71 a back drawn in no print stands on the band in its deep shade, never in its own colour', () => {
        const band = bandOf(markupOf(viewOf(fullTable(), Other)))
        expect(band).toContain('card back')
        expect(band).toContain(`fill="${scoreShade(paint.fill)}"`)
        expect(band).not.toContain(`fill="${paint.fill}"`)
    })

    it('R-3.1 at none it is an empty outline and "0"', () => {
        const none = band(choosing(), Other)
        expect(none).toContain('data-hand-backs="0"')
        expect(none).toContain('data-hand-none')
        expect(none).toContain('aria-label="0 in hand"')
        expect(none).not.toContain('card back')
    })

    it('R-3.1 it counts by handCount, never by the length of a hand held here', () => {
        const state = fullTable()
        state.getPlayerState(Owner).handCount = 1
        for (const hostView of [false, true]) {
            expect(band(state, Other, hostView)).toContain('data-hand-backs="1"')
        }
        expect(band(state, Owner)).toContain('data-hand-backs="1"')
    })

    it("the band is part of the ribbon's one press", () => {
        const markup = markupOf(viewOf(fullTable(), Other))
        const ribbon = /<button[^>]*data-open-seat-of[\s\S]*?<\/button>/.exec(markup)?.[0]
        assertExists(ribbon, 'The panel draws its ribbon')
        expect(ribbon).toContain('data-seat-band')
    })

    it('R-6.2 no hand once the final scoring is recorded', () => {
        const state = fullTable()
        state.machineState = MachineState.EndOfGame
        state.result = GameResult.Win
        state.winningPlayerIds = [Owner]
        const over = band(state, Other)
        expect(over).not.toContain('data-hand-backs')
        expect(over).toContain('data-seat-score')
        expect(over).toContain('data-score-leader')
    })
})

describe('Seat panel: a phone held sideways draws a seat as one line (contract: Phone layout, Seats)', () => {
    const lineOf = (view: SeatPanelView): string =>
        render(SeatLine, { props: { view, paint, label: 'Open', onPress: () => {} } }).body

    it('R-3.1, R-4.4.4 is the same for the seat itself, another seat, a watcher and Host View: no card held, writ or pouch', () => {
        const state = fullTable()
        const lines = [
            viewOf(state, Owner),
            viewOf(state, Other),
            viewOf(state, undefined),
            viewOf(state, undefined, Owner, true)
        ].map(lineOf)
        expect(new Set(lines).size).toBe(1)
        const [line] = lines
        expect([...line.matchAll(/data-seat-card="([^"]+)"/g)].map(([, kind]) => kind)).toEqual([
            Played
        ])
        expect(line).toContain(`aria-label="${HiddenCards.length} in hand"`)
        for (const kind of HiddenCards) {
            expect(line).not.toContain(cardOf(kind).printedName)
        }
        expect(line).not.toMatch(/data-writ|data-pouch|data-deck-note|data-supply/)
    })
})

describe('Seals and beads (S58, R-5-H1)', () => {
    function table() {
        const host = new FeudumHost(3)
        host.edit((state) => {
            giveSeal(state, Owner)
            giveSeal(state, Owner)
            giveBead(state, Owner)
        })
        return new HydratedFeudumGameState(structuredClone(host.state))
    }

    it('R-5-H1 Held seals are a count to everyone, the holder included; no seal id or value', () => {
        const mine = viewOf(table(), Owner).supply
        const theirs = viewOf(table(), Other).supply
        expect(mine.seals).toBe(2)
        expect(theirs).toEqual(mine)
        expect(JSON.stringify(mine)).not.toContain('seal.')
        const markup = markupOf(viewOf(table(), Owner))
        expect(markup).toContain('data-seals="2"')
        expect(markup).toContain("king's seal")
    })

    it('R-3.11.1 A bead shows its value to all at once', () => {
        const state = table()
        const [value] = viewOf(state, Owner).supply.beads
        expect(viewOf(state, Other).supply.beads).toEqual([value])
        expect(markupOf(viewOf(state, Other))).toContain(`bead +${value}`)
    })
})

describe('One derivation of the seat (contract: Seat panel)', () => {
    const SeatA = 'p1'

    it('R-2.2.5, R-5.3 The ribbon: name, score, numeral, the start-player crown, the waiting ring', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState(SeatA).score = 12
            state.activePlayerIds = [SeatA]
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const [first, second] = state.turnManager.turnOrder
        expect(viewOf(state, Other, first).ribbon).toMatchObject({
            name: nameOf(first),
            turnNumeral: 1,
            startPlayer: true
        })
        expect(viewOf(state, Other, second).ribbon).toMatchObject({
            turnNumeral: 2,
            startPlayer: false
        })
        expect(viewOf(state, Other, SeatA).ribbon).toMatchObject({ score: 12, deciding: true })
        const asleep = state.turnManager.turnOrder.find((id) => id !== SeatA)
        assertExists(asleep, 'The table has a second seat')
        expect(viewOf(state, Other, asleep).ribbon.deciding).toBe(false)
    })

    it('R-2.2.5, R-6.3 The start player who leads wears one crown, by the name; the lead is a laurel round the score', () => {
        const host = new FeudumHost(3)
        const [start] = host.state.turnManager.turnOrder
        host.edit((state) => {
            state.getPlayerState(start).score = 12
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const view = viewOf(state, Other, start)
        expect(view.ribbon).toMatchObject({ startPlayer: true, leading: true, score: 12 })
        // The ribbon alone: a drawn card back below it wears its own crown.
        const ribbon = /<button[^>]*data-open-seat-of[\s\S]*?<\/button>/.exec(markupOf(view))?.[0]
        assertExists(ribbon, 'The panel draws its ribbon')
        expect(ribbon.match(new RegExp(CrownPath, 'g'))).toHaveLength(1)
        expect(ribbon).toContain('data-start-player-crown')
        const band = bandOf(ribbon)
        expect(band.match(/data-score-leader/g)).toHaveLength(1)
        expect(band).toContain('title="12 vp, leading"')
        const behind = view.playerId === Owner ? Other : Owner
        expect(markupOf(viewOf(state, Other, behind))).not.toContain('data-score-leader')
    })

    it('R-2.2.5 The panels keep their places when the marker passes; the numerals and crown move', () => {
        const state = new HydratedFeudumGameState(structuredClone(new FeudumHost(3).state))
        const before = seatOrder(state)
        const was = viewOf(state, Other, before[0]).ribbon
        state.passStartingPlayer()
        expect(seatOrder(state)).toEqual(before)
        expect(viewOf(state, Other, before[0]).ribbon.turnNumeral).not.toBe(was.turnNumeral)
    })

    it('R-3.2 Each use of a card is marked', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState(Owner).played = [
                { kind: 'move', use: 'regular' },
                { kind: 'tax', use: 'special' },
                { kind: 'conquer', use: 'forfeited' },
                { kind: 'defend', use: 'defend-flip' },
                { kind: 'repeat', use: 'regular', replayedKind: 'influence' }
            ]
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        expect(viewOf(state, Other).cards.played.map(({ mark }) => mark)).toEqual([
            'regular',
            'special',
            'forfeited',
            'flipped as Defend',
            'replayed Influence'
        ])
        state.getPlayerState(Owner).played = [
            { kind: 'repeat', use: 'regular', replayedKind: 'explore', dejaVu: true }
        ]
        expect(viewOf(state, Other).cards.played[0].mark).toBe('Déjà Vu Explore')
        expect(markupOf(viewOf(state, Other))).toContain('Déjà Vu Explore')
    })

    it('R-3.15 A replayed card has the card it copied, from the state; one that copied nothing has none', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState(Owner).played = [
                { kind: 'influence', use: 'regular' },
                { kind: 'repeat', use: 'special', replayedKind: 'influence' },
                { kind: 'repeat', use: 'forfeited' }
            ]
        })
        const view = viewOf(new HydratedFeudumGameState(structuredClone(host.state)), Other)
        expect(view.cards.played.map(({ copied }) => copied?.kind)).toEqual([
            undefined,
            'influence',
            undefined
        ])
        expect(view.cards.played[1].copied).toMatchObject({ name: 'Influence' })
        const markup = markupOf(view)
        expect(markup.match(/data-card-copied="influence"/g)).toHaveLength(1)
        expect(markup.match(/data-enlarge="Influence card"/g)).toHaveLength(1)
        expect(markup).toContain('aria-label="Enlarge Repeat card, replayed Influence"')
    })

    it('R-3.2 A use other than regular is told by the card itself; its tooltip and name say it', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState(Owner).played = [
                { kind: 'move', use: 'regular' },
                { kind: 'tax', use: 'special' }
            ]
        })
        const markup = markupOf(
            viewOf(new HydratedFeudumGameState(structuredClone(host.state)), Other)
        )
        expect(markup).toContain('data-card-mark="special"')
        expect(markup).toContain('aria-label="Enlarge Tax card, special"')
        expect(markup).toContain('aria-label="Enlarge Move card"')
        expect(markup).not.toContain('data-card-cross')
        expect(markup).toContain('title="Tax card, special"')
        expect(markup).toContain('title="Move card"')
    })

    it('Contract, Playing a card: the card just ended is the last one alone, its cross under the dark', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState(Owner).played = [
                { kind: 'move', use: 'regular' },
                { kind: 'tax', use: 'forfeited' }
            ]
        })
        const view = viewOf(new HydratedFeudumGameState(structuredClone(host.state)), Other)
        const markup = markupOf({ ...view, cards: withCardEnded(view.cards) })
        expect(markup.match(/data-card-ended/g)).toHaveLength(1)
        const ended = markup.slice(markup.indexOf('data-seat-card="tax"'))
        expect(ended).toContain('data-card-ended')
        expect(ended).toContain('data-card-cross')
    })

    describe('R-3.3 The pouch', () => {
        function pouchTable(edit: (state: HydratedFeudumGameState) => void) {
            const host = new FeudumHost(3)
            host.edit(edit)
            return new HydratedFeudumGameState(structuredClone(host.state))
        }
        const choosing = (state: HydratedFeudumGameState) => {
            state.flow.selection = { finalised: [] }
        }

        it('Before it is finalised: "choosing" for others, the drafted good for the owner', () => {
            const state = pouchTable(choosing)
            expect(viewOf(state, Other).pouch).toEqual({ status: 'choosing' })
            expect(viewOf(state, Owner).pouch).toEqual({ status: 'choosing' })
            expect(
                seatPanelOf({
                    state,
                    playerId: Owner,
                    viewerId: Owner,
                    nameOf,
                    draftedPouch: 'saltpeter'
                }).pouch
            ).toEqual({ status: 'drafted', good: 'saltpeter' })
            expect(
                seatPanelOf({
                    state,
                    playerId: Owner,
                    viewerId: Other,
                    nameOf,
                    draftedPouch: 'saltpeter'
                }).pouch
            ).toEqual({ status: 'choosing' })
        })

        it('R-3.1-H1 Finalised without a good before the reveal: empty for the owner, sealed for others', () => {
            const state = pouchTable((row) => {
                row.flow.selection = { finalised: [Owner] }
            })
            expect(viewOf(state, Owner).pouch).toEqual({ status: 'empty' })
            expect(viewOf(state, Other).pouch).toEqual({ status: 'sealed' })
        })

        it('R-3.1-H1 Finalised with a good before the reveal: committed for the owner, sealed for others', () => {
            const state = pouchTable((row) => {
                row.flow.selection = { finalised: [Owner] }
                row.getPlayerState(Owner).committedPouch = 'sulfur'
            })
            expect(viewOf(state, Owner).pouch).toEqual({ status: 'committed', good: 'sulfur' })
            // The others learn only that the hand is final, never whether a good went in.
            expect(viewOf(state, Other).pouch).toEqual({ status: 'sealed' })
        })

        it('R-3.1-H1 Drawn sealed: the owner its good beside a lock, the others a lock alone; no words, the lock read out', () => {
            const state = pouchTable((row) => {
                row.flow.selection = { finalised: [Owner] }
                row.getPlayerState(Owner).committedPouch = 'sulfur'
            })
            const own = markupOf(viewOf(state, Owner))
            const within = (markup: string, from: string) => {
                const rest = markup.slice(markup.indexOf(from))
                return rest.slice(0, rest.indexOf('</div>'))
            }
            const ownPouch = within(own, 'data-pouch="committed"')
            expect(own).toContain('data-pouch-good="sulfur"')
            expect(ownPouch).toMatch(/aria-label="sealed"[^>]*data-lock/)
            expect(plainText(ownPouch.slice(ownPouch.indexOf('>') + 1))).toBe('')
            const other = markupOf(viewOf(state, Other))
            expect(other).toContain('data-pouch="sealed"')
            expect(other).not.toContain('data-pouch-good')
            const otherPouch = within(other, 'data-pouch="sealed"')
            expect(otherPouch).toMatch(/aria-label="sealed"[^>]*data-lock/)
            expect(plainText(otherPouch.slice(otherPouch.indexOf('>') + 1))).toBe('')
            expect(other).not.toContain('hidden until all finalise')
        })

        it('R-3.1-H1 After the reveal a seat without a good is empty for all', () => {
            const state = pouchTable((row) => {
                row.flow.selection = undefined
            })
            expect(viewOf(state, Other).pouch).toEqual({ status: 'empty' })
        })

        it('Finalised: named to all, and spent once used', () => {
            const state = pouchTable((row) => {
                const player = row.getPlayerState(Owner)
                row.supply.haversack.sulfur -= 1
                player.pouch = 'sulfur'
            })
            expect(viewOf(state, Other).pouch).toEqual({
                status: 'finalised',
                good: 'sulfur',
                note: 'sequential',
                spent: false
            })
            state.getPlayerState(Owner).sequentialUsed = true
            expect(viewOf(state, Other).pouch).toMatchObject({ spent: true })

            state.getPlayerState(Owner).pouch = 'saltpeter'
            state.getPlayerState(Owner).played = ['move', 'tax', 'harvest', 'guild'].map(() => ({
                kind: 'move',
                use: 'regular'
            }))
            expect(viewOf(state, Other).pouch).toEqual({
                status: 'finalised',
                good: 'saltpeter',
                note: 'extra action',
                spent: false
            })
            state.getPlayerState(Owner).played.push({ kind: 'move', use: 'regular' })
            expect(viewOf(state, Other).pouch).toMatchObject({ spent: true })
        })
    })

    it('R-1.1, R-4.3.3, R-4.10.2, R-5.3 Supply and barrel, as public state has them', () => {
        const host = new FeudumHost(3)
        let tile = ''
        host.edit((state) => {
            tile = giveTile(state, Owner)
            fillBarrel(state, Owner, 2)
            state.voyageTrack[Owner] = 'track.voyage.3'
            state.militaryService[Owner] = 'track.military.1'
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const player = state.getPlayerState(Owner)
        const { supply, barrel } = viewOf(state, Other)

        expect(supply.goods.map(({ count }) => count)).toEqual(
            supply.goods.map(({ good }) => player.goods[good])
        )
        expect(supply.shillings).toBe(player.shillings)
        expect(supply.markers).toBe(player.influenceSupply)
        expect(supply).toMatchObject({ freeDiscs: 1, discsOf: 3 })
        expect(supply.vessels.map(({ vessel }) => vessel)).toEqual([
            'ship',
            'submersible',
            'flying-machine'
        ])
        expect(supply.tiles).toEqual([
            {
                tileId: tile,
                epoch: RegionTiles.find(({ id }) => id === tile)?.epoch,
                region: RegionTiles.find(({ id }) => id === tile)?.region,
                landscape: state.tileLandscapes[tile]
            }
        ])
        expect(barrel).toEqual({ sulfur: 2, capacity: 3 })
    })

    it('R-4.5 No guild crest, star, rank badge or flag on the panel: the guild standings hold them', () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            const space = ruleTown(state, Owner)
            const pawn = state.getPlayerState(Owner).pawns[0]
            pawn.spaceId = space
            pawn.character = 'farmer'
            state.guilds.tracks.farmer = { master: { playerId: Owner, reeve: true } }
        })
        const markup = markupOf(
            viewOf(new HydratedFeudumGameState(structuredClone(host.state)), Other)
        )
        for (const gone of ['data-guild-crest', 'data-stars', 'data-rank', 'data-reeve', '★']) {
            expect(markup).not.toContain(gone)
        }
        expect(markup).not.toContain('no marker')
        expect(markup).not.toContain('outranked')
    })

    it("R-3.7.5, R-4.9.2 The panel tells no service, vassal or voyage: the board's tracks do", () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            state.militaryService[Owner] = 'track.military.2'
            state.voyageTrack[Owner] = 'track.voyage.4'
            buildFeudum(state, Owner, emptySpace(state, 'town'))
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const markup = markupOf(viewOf(state, Other))
        expect(markup).not.toMatch(/service|vassal|voyage/i)
    })

    it("Contract, Seat panel: the seat's own panel keeps three lines under the ribbon, each piece named", () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            giveSeal(state, Owner)
            fillBarrel(state, Owner, 1)
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const player = state.getPlayerState(Owner)
        const markup = markupOf(viewOf(state, Owner))
        const lines = [...markup.matchAll(/data-seat-line="([a-z]+)"/g)].map(([, line]) => line)
        expect(lines).toEqual(['cards', 'supply', 'holdings'])

        const [, supply] = markup.split('data-seat-line="supply"')
        const [supplyLine, holdingsLine] = supply.split('data-seat-line="holdings"')
        for (const piece of [
            'data-supply-good="food"',
            'data-supply-shillings',
            'data-seals="1"'
        ]) {
            expect(supplyLine).toContain(piece)
        }
        for (const piece of [
            `data-supply-markers="${player.influenceSupply}"`,
            'data-supply-discs',
            'data-barrel="1"',
            'data-writ-count="0"'
        ]) {
            expect(holdingsLine).toContain(piece)
        }
        expect(holdingsLine).toContain('aria-label="Bram\'s influence marker"')
        expect(holdingsLine).toContain('title="wine barrel: 1 of 3 sulfur"')
        expect(holdingsLine).toContain(
            `title="${player.influenceSupply} influence markers in supply"`
        )
        expect(markup).not.toContain('data-supply-vessel')
        expect(markup).not.toContain('data-supply-tile')
        expect(markup).not.toContain('data-supply-bead')
        expect(markup).not.toContain('data-pouch')
    })

    it("Contract, Seat panel: another seat's panel is its cards line, then one row in the plate's order, no barrel, its discs the free count", () => {
        const host = new FeudumHost(3)
        host.edit((state) => {
            giveSeal(state, Owner)
            fillBarrel(state, Owner, 1)
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const player = state.getPlayerState(Owner)
        const markup = markupOf(viewOf(state, Other))
        const lines = [...markup.matchAll(/data-seat-line="([a-z]+)"/g)].map(([, line]) => line)
        expect(lines).toEqual(['cards', 'row'])
        const [, row] = markup.split('data-seat-line="row"')
        const order = [
            ...Goods.map((good) => `data-supply-good="${good}"`),
            'data-supply-shillings',
            `data-supply-markers="${player.influenceSupply}"`,
            `data-supply-discs="${state.freeDiscs(Owner)}"`,
            'data-writ-count="0"',
            'data-seals="1"'
        ].map((piece) => row.indexOf(piece))
        expect(order.every((at) => at >= 0)).toBe(true)
        expect(order).toEqual(order.toSorted((a, b) => a - b))
        expect(row).not.toContain('data-barrel')
        expect(row).not.toMatch(/\d\/\d/)
        expect(row).not.toContain('<button')
        expect(row).not.toContain('data-enlarge')
    })

    it("R-1.1 Pawns in supply are the panel's tooltip", () => {
        const view = viewOf(fullTable(), Other)
        const markup = markupOf({ ...view, pawnsInSupply: 1 })
        expect(markup).toContain('title="1 pawn in supply"')
    })
})

describe('Open a seat and enlarge (S59, contract: Seat panel)', () => {
    const view = viewOf(fullTable(), Other)

    it('R-X.1 The ribbon is one button, and says what it does', () => {
        const opens = render(SeatPanel, {
            props: { view, paint, ribbonLabel: "Open Name's seat", onRibbon: () => {} }
        }).body
        expect(opens.match(/<button/g)).toHaveLength(1)
        expect(opens).toContain('aria-label="Open Name\'s seat"')
    })

    it('R-5.1 The same panel at a larger size: same pieces, bigger', () => {
        const widths = (markup: string) =>
            [...markup.matchAll(/<svg[^>]*\bwidth="([\d.]+)"/g)].map(([, width]) => Number(width))
        const pieces = (markup: string) => markup.match(/data-[a-z-]+(="[^"]*")?/g)
        const column = render(SeatPanelOnTable, { props: { view, paint } }).body
        const reading = render(SeatPanelOnTable, { props: { view, paint, reading: true } }).body

        expect(pieces(reading)).toEqual(pieces(column))
        expect(Math.max(...widths(reading))).toBeGreaterThan(Math.max(...widths(column)))
    })

    it("R-4.4.4, R-5.1 On a table every card, writ, tile and bead is a press, another seat's row aside; alone, a plain piece", () => {
        const onTable = markupOf(viewOf(fullTable(), Owner))
        expect(onTable).toContain('data-enlarge="Move card"')
        expect(onTable).toContain(`data-enlarge="${writName(HeldWrit.id)}"`)

        const backs = markupOf(view)
        expect(backs).toContain('data-enlarge="Move card"')
        expect(backs).not.toContain('data-enlarge="card back"')
        expect(backs).not.toContain('data-enlarge="writ back"')
        expect(backs).not.toContain('data-enlarge="sealed writ back"')

        const alone = render(SeatPanel, { props: { view, paint } }).body
        expect(alone).not.toContain('data-enlarge')
    })
})
