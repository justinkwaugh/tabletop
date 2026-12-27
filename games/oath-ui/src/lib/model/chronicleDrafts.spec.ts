import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color } from '@tabletop/common'
import {
    ActionType,
    BoardSide,
    MachineState,
    CHRONICLE_STORY_LIMIT,
    ChronicleStep,
    HydratedOathGameState,
    OathRevision,
    OathType,
    Suit,
    chronicleSuitLeaders,
    citizenshipEligible,
    edificeChoices,
    vowableOaths
} from '@tabletop/oath'
import { served } from '@tabletop/oath/testing'
import { addedBySuit, storyDraft, storyWritable } from './chronicleDrafts.js'
import {
    ALCHEMIST,
    ANN,
    DANA,
    FAE_MERCHANT,
    GREAT_SPIRE,
    HERALD,
    LONGBOWS,
    RHYS,
    SALT_THE_EARTH,
    gameOneAt,
    gameThreeBoardsChosen,
    gameThreeContinued,
    gameThreeDanaChose,
    gameTwoAt,
    gameTwoSaltedAtBuild
} from '$lib/testing/chronicleTables.js'
import { disposeSessions, openSessionOn, type PlayedTable } from '$lib/testing/sessionHarness.js'

afterEach(() => disposeSessions())

/** The chooser's own view: what their client is served. */
function chooserView(table: PlayedTable, playerId: string): HydratedOathGameState {
    return new HydratedOathGameState(served(table.state, { kind: 'player', playerId }))
}

const full = (table: PlayedTable) => new HydratedOathGameState(table.state)

describe('each step’s offer, on the chooser’s served view and on the full state alike', () => {
    it('the Vow: every Oath but this game’s, in the Law’s order; Supremacy is never shown', async () => {
        const table = gameOneAt('vow')
        expect(vowableOaths(chooserView(table, DANA))).toEqual(vowableOaths(full(table)))
        const session = await openSessionOn(table)
        expect(session.gameState.chronicle?.step).toBe(ChronicleStep.Vow)
        expect(session.oathPick.oaths).toEqual([
            OathType.ThePeople,
            OathType.Protection,
            OathType.Devotion
        ])
        expect(session.oathPick.picked).toBeUndefined()
        session.oathPick.pick(OathType.Supremacy)
        expect(session.oathPick.picked).toBeUndefined()
        session.oathPick.pick(OathType.Protection)
        expect(session.oathPick.picked).toBe(OathType.Protection)
    })

    it('the offer: every other Exile; never the winner or the Chancellor; chips toggle', async () => {
        const table = gameOneAt('offer')
        expect(citizenshipEligible(chooserView(table, DANA))).toEqual([ANN])
        expect(citizenshipEligible(full(table))).toEqual([ANN])
        const session = await openSessionOn(table)
        const offer = session.chronicleOffer
        expect(offer.eligible).toEqual([ANN])
        expect(offer.eligible).not.toContain(DANA)
        expect(offer.eligible).not.toContain(RHYS)
        offer.toggle(ANN)
        expect(offer.picked).toEqual([ANN])
        offer.toggle(ANN)
        expect(offer.picked).toEqual([])
    })

    it('the answer: only the offered Exile is asked; the winner offers nothing more', async () => {
        const session = await openSessionOn(gameOneAt('answer'))
        expect(session.myPlayer?.id).toBe(ANN)
        expect(session.validActionTypes).toEqual([ActionType.AnswerChronicleCitizenship])
        expect(session.chronicleOffer.eligible).toEqual([])
    })

    it('the build: a denizen at each ruled site whose suit’s edifice is in the Archive, ringed', async () => {
        const table = gameTwoAt('build')
        expect(edificeChoices(chooserView(table, ANN))).toEqual(edificeChoices(full(table)))
        const session = await openSessionOn(table)
        const build = session.chronicleBuild
        expect(build.ringed).toEqual([LONGBOWS, HERALD, FAE_MERCHANT, ALCHEMIST])
        expect(session.selectableCards).toEqual(build.ringed)
        expect(build.repairOffered).toBe(false)
        expect(build.pointed).toBeUndefined()
        build.point(LONGBOWS)
        expect(build.pointed).toMatchObject({
            cardId: LONGBOWS,
            edificeId: 'edifice.order.sprawling-rampart',
            repair: false
        })
        expect(session.mapPick).toMatchObject({ kind: 'build', choosing: true })
    })

    it('the build: from revision 31 Salt the Earth on the Drowned City, capacity 0, is not ringed; at revision 30 it is', async () => {
        const after = gameTwoSaltedAtBuild(OathRevision.EngineFixes26)
        expect(edificeChoices(chooserView(after, ANN))).toEqual(edificeChoices(full(after)))
        const build = (await openSessionOn(after)).chronicleBuild
        expect(build.ringed).toEqual([LONGBOWS, HERALD, FAE_MERCHANT])
        build.point(SALT_THE_EARTH)
        expect(build.pointed).toBeUndefined()

        const before = gameTwoSaltedAtBuild(OathRevision.Chronicle)
        expect(edificeChoices(chooserView(before, ANN))).toEqual(edificeChoices(full(before)))
        const old = (await openSessionOn(before)).chronicleBuild
        expect(old.ringed).toEqual([LONGBOWS, HERALD, FAE_MERCHANT, SALT_THE_EARTH])
        old.point(SALT_THE_EARTH)
        expect(old.pointed).toMatchObject({
            cardId: SALT_THE_EARTH,
            edificeId: 'edifice.discord.festival-district',
            repair: false
        })
    })

    it('a ruin the winner rules is ringed for repair; its site’s denizens are not', async () => {
        const session = await openSessionOn(gameTwoAt('ruin'))
        const build = session.chronicleBuild
        expect(build.ringed).toContain(GREAT_SPIRE)
        expect(build.ringed).not.toContain(ALCHEMIST)
        expect(build.repairOffered).toBe(true)
        build.point(GREAT_SPIRE)
        expect(build.pointed).toMatchObject({ edificeId: GREAT_SPIRE, repair: true })
    })

    it('the suit: only the tied suits, in the clockwise order; each adds 3, 2 and 1', async () => {
        const table = gameTwoAt('suit')
        expect(chronicleSuitLeaders(chooserView(table, ANN))).toEqual(
            chronicleSuitLeaders(full(table))
        )
        const session = await openSessionOn(table)
        expect(session.chronicleSuit.suits).toEqual([Suit.Order, Suit.Hearth])
        expect(addedBySuit(Suit.Order)).toEqual([
            { suit: Suit.Order, count: 3 },
            { suit: Suit.Hearth, count: 2 },
            { suit: Suit.Beast, count: 1 }
        ])
        expect(addedBySuit(Suit.Nomad)).toEqual([
            { suit: Suit.Nomad, count: 3 },
            { suit: Suit.Discord, count: 2 },
            { suit: Suit.Arcane, count: 1 }
        ])
    })

    it('the heal: the tied stacks, each taking what it holds when that is under six', async () => {
        const table = gameTwoAt('heal')
        expect(chooserView(table, ANN).chronicle?.healTie).toEqual(full(table).chronicle?.healTie)
        const session = await openSessionOn(table)
        expect(session.healStack.suits).toEqual([Suit.Order, Suit.Beast])
        expect(session.healStack.count).toBe(5)
    })

    it('a seat the step does not wait on is offered nothing: Ann, answering, sees no Vow, offer or rings', async () => {
        const session = await openSessionOn(gameOneAt('answer'))
        expect(session.oathPick.oaths).toEqual([])
        expect(session.chronicleOffer.eligible).toEqual([])
        expect(session.chronicleBuild.ringed).toEqual([])
        expect(session.chronicleSuit.suits).toEqual([])
        expect(session.healStack.suits).toEqual([])
        expect(session.mapPick).toBeUndefined()
    })
})

describe('R-1.9 — a continued game’s board pick', () => {
    it('offers the boxed boards on their saved sides; a board not in the box cannot be picked', async () => {
        const session = await openSessionOn(gameThreeContinued())
        expect(session.gameState.machineState).toBe(MachineState.ChooseBoard)
        const boards = session.boardPick.boards
        expect(boards.map((board) => board.color)).toEqual(
            session.gameState.boardChoice?.free.map((board) => board.color)
        )
        expect(boards.find((board) => board.color === Color.Blue)?.side).toBe(BoardSide.Citizen)
        session.boardPick.pick(Color.Purple)
        expect(session.boardPick.picked).toBeUndefined()
        session.boardPick.pick(Color.Blue)
        expect(session.boardPick.picked?.color).toBe(Color.Blue)
    })

    it('a board taken leaves the box, and none is offered once every board is chosen', async () => {
        const next = await openSessionOn(gameThreeDanaChose())
        expect(next.boardPick.boards.map((board) => board.color)).not.toContain(Color.Blue)
        expect(next.boardPick.boards.length).toBeGreaterThan(0)
        const done = await openSessionOn(gameThreeBoardsChosen())
        expect(done.gameState.machineState).toBe(MachineState.Setup)
        expect(done.boardPick.boards).toEqual([])
    })

    it('Confirm sends the pick as the chooser’s own ChooseBoard', async () => {
        const session = await openSessionOn(gameThreeContinued())
        const chooseBoard = vi.spyOn(session, 'chooseBoard').mockResolvedValue()
        session.boardPick.pick(Color.Blue)
        await session.boardPick.confirm()
        expect(chooseBoard).toHaveBeenCalledWith(Color.Blue)
    })
})

describe('the story', () => {
    it('is capped at 1,000 code points, not UTF-16 units: an astral character counts once', () => {
        expect(CHRONICLE_STORY_LIMIT).toBe(1000)
        const astral = '🜂'.repeat(1000)
        expect(astral.length).toBe(2000)
        expect(storyDraft(astral)).toEqual({ text: astral, left: 0, countShown: true })
        expect(storyDraft(`${astral}a`).text).toBe(astral)
    })

    it('shows the count only in the last hundred: 930 characters leave "70 left"', () => {
        expect(storyDraft('a'.repeat(899)).countShown).toBe(false)
        expect(storyDraft('a'.repeat(930))).toMatchObject({ left: 70, countShown: true })
    })

    it('"Write" appears once there is text', () => {
        expect(storyWritable('')).toBe(false)
        expect(storyWritable('  \n ')).toBe(false)
        expect(storyWritable('The title stayed.')).toBe(true)
    })

    it('lives on the session, not in the panel: 930 characters stored are read back with "70 left"', async () => {
        const session = await openSessionOn(gameOneAt('story'))
        expect(session.chronicleStory.text).toBe('')
        expect(session.chronicleStory.edit('a'.repeat(930))).toBe('a'.repeat(930))
        // The panel is drawn again on stepping into History or toggling full screen: a fresh mount
        // reads the session's draft, so the story is still there.
        expect(session.chronicleStory.text).toBe('a'.repeat(930))
        expect(session.chronicleStory).toMatchObject({ left: 70, countShown: true, writable: true })
        expect(session.hasManualDraft).toBe(true)
        expect(session.chronicleStory.edit('a'.repeat(1200))).toBe('a'.repeat(1000))
        expect(session.chronicleStory.text).toBe('a'.repeat(1000))
    })

    it('Undo clears the typed story before it undoes any sent action', async () => {
        const session = await openSessionOn(gameOneAt('story'))
        // The platform's own Undo, which would take back a sent action.
        const undone = vi.spyOn(Object.getPrototypeOf(Object.getPrototypeOf(session)), 'undo')
        session.chronicleStory.edit('The title stayed.')
        await session.undo()
        expect(session.chronicleStory.text).toBe('')
        expect(session.hasManualDraft).toBe(false)
        expect(undone).not.toHaveBeenCalled()
        undone.mockRestore()
    })

    it('an emptied box holds no draft', async () => {
        const session = await openSessionOn(gameOneAt('story'))
        session.chronicleStory.edit('The')
        session.chronicleStory.edit('')
        expect(session.hasManualDraft).toBe(false)
    })

    it('Write sends the typed story and clears it; Skip sends none and clears it', async () => {
        const session = await openSessionOn(gameOneAt('story'))
        const sent = vi.spyOn(session, 'applyAction').mockResolvedValue()
        session.chronicleStory.edit('The title stayed.')
        await session.chronicleStory.write()
        expect(sent).toHaveBeenCalledTimes(1)
        expect(sent.mock.calls[0][0]).toMatchObject({
            type: ActionType.WriteChronicleStory,
            text: 'The title stayed.'
        })
        expect(session.chronicleStory.text).toBe('')

        session.chronicleStory.edit('Not this one.')
        await session.chronicleStory.skip()
        expect(sent.mock.calls[1][0]).toMatchObject({ type: ActionType.SkipChronicleStory })
        expect(session.chronicleStory.text).toBe('')
    })

    it('the result is unset until the story step is answered', () => {
        expect(gameOneAt('story').state.result).toBeUndefined()
        expect(gameOneAt('result').state.result).toBeDefined()
    })
})
