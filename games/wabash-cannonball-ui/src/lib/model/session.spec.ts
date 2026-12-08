import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists, type GameAction } from '@tabletop/common'
import { GameSession } from '@tabletop/frontend-components'
import {
    ActionType,
    Decision,
    MachineState,
    RailroadId,
    ShareAuctionKind,
    addShare,
    buildChoices,
    buildCost,
    developableHexes,
    developmentEffects,
    minimumBid
} from '@tabletop/wabash-cannonball'
import {
    act,
    disposeSessions,
    edited,
    holdings,
    hydrated,
    onTheClock,
    openSessionHoldingSaves,
    openSessionOn,
    openedTable,
    played,
    seatId,
    startTable,
    type PlayedTable
} from '$lib/testing/sessionHarness.js'
import { PickStep } from '$lib/utils/pickFocus.js'
import { LedgerMark, type WabashGameSession } from './session.svelte.js'

afterEach(() => {
    disposeSessions()
    vi.restoreAllMocks()
})

function spyOnApply() {
    return vi.spyOn(GameSession.prototype, 'applyAction').mockResolvedValue()
}

function sent(apply: ReturnType<typeof spyOnApply>): GameAction[] {
    return apply.mock.calls.map(([action]) => action)
}

// Opened after the opening auctions, Dana (who bought the PA share) chooses the first Decision.
async function decisionSession(table: PlayedTable = openedTable()): Promise<WabashGameSession> {
    const session = await openSessionOn(table)
    expect(session.choosingDecision).toBe(true)
    return session
}

// Dana has chosen Expansion with the PA and builds its first track.
function expandingTable(): PlayedTable {
    return act(openedTable(), { type: ActionType.Expand, railroadId: RailroadId.PA })
}

describe('the opening auctions', () => {
    it('plays all four through the session, each bid and pass the session sends', async () => {
        const buyers: Partial<Record<RailroadId, string>> = {
            [RailroadId.PA]: seatId('Dana'),
            [RailroadId.BO]: seatId('Rhys'),
            [RailroadId.CO]: seatId('Ann'),
            [RailroadId.NYC]: seatId('Tovah')
        }
        let table = startTable(4)
        for (let step = 0; table.state.machineState === MachineState.ShareBidding; step++) {
            expect(step).toBeLessThan(40)
            const session = await openSessionOn(table)
            const auction = session.auction
            assertExists(auction, 'An opening auction is open')
            expect(session.bidding).toBe(true)
            const apply = spyOnApply()
            const opening = !hydrated(table).bidding().hasBid
            if (opening && buyers[auction.railroadId] === session.myPlayerId) {
                await session.placeBid(auction.smallestBid)
            } else {
                await session.passBid()
            }
            const [action] = sent(apply)
            assertExists(action, 'The session sent an action')
            table = played(table, action)
            apply.mockRestore()
            disposeSessions()
        }
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(
            Object.fromEntries(
                table.state.railroads.map((railroad) => [railroad.id, railroad.shares])
            )
        ).toEqual({
            [RailroadId.PA]: holdings(seatId('Dana')),
            [RailroadId.BO]: holdings(seatId('Rhys')),
            [RailroadId.NYC]: holdings(seatId('Tovah')),
            [RailroadId.CO]: holdings(seatId('Ann')),
            [RailroadId.Wabash]: {}
        })
    })

    it('shows the PA auction with no high bid yet, the railroads up next and every seat', async () => {
        const table = startTable(4)
        const session = await openSessionOn(table)
        expect(session.auction).toMatchObject({
            kind: ShareAuctionKind.Initial,
            railroadId: RailroadId.PA,
            high: undefined,
            smallestBid: 7,
            currentBidderId: onTheClock(table),
            upNext: [RailroadId.BO, RailroadId.CO, RailroadId.NYC]
        })
        expect(session.auction?.seats.map((seat) => seat.playerId)).toHaveLength(4)
    })

    it('names the high bid and its bidder once bids are made', async () => {
        let table = startTable(4)
        const opener = onTheClock(table)
        table = act(table, { type: ActionType.PlaceBid, amount: 9 })
        const second = onTheClock(table)
        table = act(table, { type: ActionType.PlaceBid, amount: 12 })
        table = act(table, { type: ActionType.PassBid })
        const session = await openSessionOn(table)
        expect(opener).not.toBe(second)
        expect(session.auction?.high).toEqual({ playerId: second, amount: 12 })
    })

    it('runs the bidder’s range from the smallest bid to their cash, and sends no bid outside it', async () => {
        let table = startTable(4)
        table = act(table, { type: ActionType.PlaceBid, amount: 10 })
        const session = await openSessionOn(table)
        expect(session.bidRange).toEqual({ lowest: 11, highest: 30 })
        const apply = spyOnApply()
        await session.placeBid(10)
        await session.placeBid(31)
        await session.placeBid(11)
        expect(sent(apply)).toMatchObject([{ type: ActionType.PlaceBid, amount: 11 }])
    })

    it('marks the auctioned railroad’s ledger', async () => {
        const session = await openSessionOn(startTable(4))
        expect(session.ledgerMarks.get(RailroadId.PA)).toBe(LedgerMark.Auctioned)
    })
})

describe('available Decisions', () => {
    it('lists each Decision with its marker, and none at End as available', async () => {
        const table = edited(openedTable(), (state) => {
            state.decisions[Decision.Capitalization] = 3
            state.decisions[Decision.Development] = 3
            state.decisions[Decision.Expansion] = 2
        })
        const session = await decisionSession(table)
        expect(session.decisions).toEqual([
            { decision: Decision.Capitalization, marker: 3, end: 3, available: false },
            { decision: Decision.Development, marker: 3, end: 4, available: true },
            { decision: Decision.Expansion, marker: 2, end: 5, available: true }
        ])
    })

    it('stages an available Decision and not one at End', async () => {
        const table = edited(openedTable(), (state) => {
            state.decisions[Decision.Capitalization] = 3
        })
        const session = await decisionSession(table)
        session.chooseDecision(Decision.Capitalization)
        expect(session.stagedDecision).toBeUndefined()
        session.chooseDecision(Decision.Development)
        expect(session.stagedDecision).toBe(Decision.Development)
    })

    it('pops the staged Decision on Undo without undoing an action, then undoes the last action', async () => {
        const session = await decisionSession()
        const undoAction = vi
            .spyOn(GameSession.prototype, 'undoCommittedAction')
            .mockResolvedValue()
        session.chooseDecision(Decision.Expansion)
        expect(session.hasLocalSelection).toBe(true)
        await session.undo()
        expect(session.stagedDecision).toBeUndefined()
        expect(undoAction).not.toHaveBeenCalled()
        await session.undo()
        expect(undoAction).toHaveBeenCalledOnce()
    })

    it('asks for a Decision until one is staged, and switches the staged one with one press', async () => {
        const session = await decisionSession()
        const undoAction = vi
            .spyOn(GameSession.prototype, 'undoCommittedAction')
            .mockResolvedValue()
        expect(session.pickingDecision).toBe(true)
        session.chooseDecision(Decision.Expansion)
        expect(session.pickingDecision).toBe(false)
        session.chooseDecision(Decision.Development)
        expect(session.stagedDecision).toBe(Decision.Development)
        // The switch replaced the stage, so one Undo returns to asking.
        await session.undo()
        expect(session.stagedDecision).toBeUndefined()
        expect(session.pickingDecision).toBe(true)
        expect(undoAction).not.toHaveBeenCalled()
    })

    it('stages again the Decision whose Action Undo takes back, and the next Undo pops it', async () => {
        // A local game, so the Undo runs here as on a hotseat table.
        const { session, release } = await openSessionHoldingSaves(expandingTable())
        release()
        expect(session.undoableAction?.type).toBe(ActionType.Expand)
        await session.undo()
        await session.waitForVisibleTransitionSettled()
        expect(session.choosingDecision).toBe(true)
        expect(session.stagedDecision).toBe(Decision.Expansion)
        await session.undo()
        expect(session.stagedDecision).toBeUndefined()
        expect(session.pickingDecision).toBe(true)
    })

    it('marks the Decision still running: Expansion while its track is laid, Capitalization through its auction', async () => {
        expect((await openSessionOn(expandingTable())).activeDecision).toBe(Decision.Expansion)
        const offering = await decisionSession()
        offering.chooseDecision(Decision.Capitalization)
        const [offer] = offering.shareOffers
        assertExists(offer, 'A share is offered')
        const auction = await openSessionOn(
            act(openedTable(), { type: ActionType.Capitalize, railroadId: offer.railroadId })
        )
        expect(auction.gameState.shareAuction?.kind).toBe(ShareAuctionKind.Capitalization)
        expect(auction.activeDecision).toBe(Decision.Capitalization)
    })

    it('offers nothing to a player who is not acting', async () => {
        const table = startTable(4)
        const session = await openSessionOn(table)
        session.chooseDecision(Decision.Expansion)
        expect(session.choosingDecision).toBe(false)
        expect(session.stagedDecision).toBeUndefined()
    })
})

describe('offerable shares', () => {
    it('offers each railroad with an unsold share at its minimum, and not the Wabash before it opens', async () => {
        const table = openedTable()
        const session = await decisionSession(table)
        expect(session.shareOffers).toEqual([])
        session.chooseDecision(Decision.Capitalization)
        const state = hydrated(table)
        expect(session.shareOffers).toEqual(
            [RailroadId.PA, RailroadId.BO, RailroadId.NYC, RailroadId.CO].map((railroadId) => ({
                railroadId,
                minimum: minimumBid(state, railroadId)
            }))
        )
        expect(session.shareOffers.map((offer) => offer.minimum)).toEqual([4, 3, 4, 3])
        expect(session.ledgerMarks.get(RailroadId.BO)).toBe(LedgerMark.Selectable)
        expect(session.ledgerMarks.has(RailroadId.Wabash)).toBe(false)
    })

    it('sends the Decision with the share chosen, or with none', async () => {
        const session = await decisionSession()
        session.chooseDecision(Decision.Capitalization)
        const apply = spyOnApply()
        await session.capitalize(RailroadId.Wabash)
        await session.capitalize(RailroadId.BO)
        await session.capitalize()
        const [withShare, withNone] = sent(apply)
        expect(sent(apply)).toHaveLength(2)
        expect(withShare).toMatchObject({ type: ActionType.Capitalize, railroadId: RailroadId.BO })
        expect(withNone).toMatchObject({ type: ActionType.Capitalize })
        expect(withNone).not.toHaveProperty('railroadId')
    })

    it('drops a sold-out railroad', async () => {
        const table = edited(openedTable(), (state) => {
            state.railroad(RailroadId.PA).shares = holdings('dana', 'rhys', 'ann')
        })
        const session = await decisionSession(table)
        session.chooseDecision(Decision.Capitalization)
        expect(session.shareOffers.map((offer) => offer.railroadId)).not.toContain(RailroadId.PA)
    })
})

describe('developable hexes', () => {
    // NYC has reached Albany, a city it may develop, and Buffalo is held by nobody.
    function withNycInAlbany(): PlayedTable {
        return edited(openedTable(), (state) => {
            state.railroad(RailroadId.NYC).track.push('albany')
        })
    }

    it('offers every hex that may be developed as a pick, with what each railroad there gains', async () => {
        const table = withNycInAlbany()
        const session = await decisionSession(table)
        expect(session.developTargets).toEqual([])
        session.chooseDecision(Decision.Development)
        const state = hydrated(table)
        expect(session.developTargets).toEqual(
            developableHexes(state).map((hexId) => ({
                hexId,
                effects: developmentEffects(state, hexId)
            }))
        )
        expect(session.developTargets.find((target) => target.hexId === 'albany')).toEqual({
            hexId: 'albany',
            effects: [{ railroadId: RailroadId.NYC, income: 2, treasury: 0 }]
        })
    })

    it('sends the Decision with the hex tapped, or with none, and nothing for a hex not offered', async () => {
        const session = await decisionSession(withNycInAlbany())
        session.chooseDecision(Decision.Development)
        const apply = spyOnApply()
        await session.develop('buffalo')
        await session.develop('albany')
        await session.develop()
        expect(sent(apply)).toHaveLength(2)
        expect(sent(apply)[0]).toMatchObject({ type: ActionType.Develop, hexId: 'albany' })
        expect(sent(apply)[1]).not.toHaveProperty('hexId')
    })

    it('hands the next seat the Development step once an Expansion ends itself on its third track', async () => {
        let table = act(openedTable(), { type: ActionType.Expand, railroadId: RailroadId.PA })
        // The costliest hex each time, as the table's screenshot does: timber, which may be
        // developed once PA holds it.
        for (let built = 0; built < 3; built++) {
            const state = hydrated(table)
            const [hexId] = buildChoices(state, RailroadId.PA, built).toSorted(
                (a, b) => buildCost(state, RailroadId.PA, b) - buildCost(state, RailroadId.PA, a)
            )
            assertExists(hexId, 'PA can build')
            table = act(table, { type: ActionType.BuildTrack, hexId })
        }
        expect(table.actions.at(-1)?.type).toBe(ActionType.CompleteExpansion)
        const next = onTheClock(table)
        expect(next).not.toBe(seatId('Dana'))
        const session = await decisionSession(table)
        expect(session.myPlayerId).toBe(next)
        session.chooseDecision(Decision.Development)
        expect(session.stagedDecision).toBe(Decision.Development)
        expect(session.developTargets.map((target) => target.hexId)).toEqual(
            developableHexes(hydrated(table))
        )
        expect(session.developTargets.length).toBeGreaterThan(0)
        expect(session.choosingDecision).toBe(true)
        expect(session.expanding).toBe(false)
    })
})

describe('buildable hexes', () => {
    it('offers each railroad the player holds, with its treasury and cubes left', async () => {
        const table = edited(openedTable(), (state) => {
            addShare(state.railroad(RailroadId.BO), seatId('Dana'))
        })
        const session = await decisionSession(table)
        session.chooseDecision(Decision.Expansion)
        expect(session.expandChoices).toEqual([
            { railroadId: RailroadId.PA, treasury: 7, cubesLeft: 19 },
            { railroadId: RailroadId.BO, treasury: 6, cubesLeft: 21 }
        ])
        expect(session.ledgerMarks.get(RailroadId.BO)).toBe(LedgerMark.Selectable)
        const apply = spyOnApply()
        await session.expand(RailroadId.NYC)
        await session.expand(RailroadId.BO)
        await session.expand()
        expect(sent(apply)).toHaveLength(2)
        expect(sent(apply)[0]).toMatchObject({ type: ActionType.Expand, railroadId: RailroadId.BO })
        expect(sent(apply)[1]).not.toHaveProperty('railroadId')
    })

    it('offers no railroad that could lay no track now: one with an empty treasury is left out, Build nothing stays', async () => {
        const table = edited(openedTable(), (state) => {
            addShare(state.railroad(RailroadId.BO), seatId('Dana'))
            state.railroad(RailroadId.BO).treasury = 0
        })
        const session = await decisionSession(table)
        session.chooseDecision(Decision.Expansion)
        expect(session.expandChoices.map((choice) => choice.railroadId)).toEqual([RailroadId.PA])
        const apply = spyOnApply()
        await session.expand(RailroadId.BO)
        await session.expand()
        expect(sent(apply)).toHaveLength(1)
        expect(sent(apply)[0]).not.toHaveProperty('railroadId')
    })

    it('offers each hex the building railroad may enter and pay for, with that track’s cost', async () => {
        const table = expandingTable()
        const session = await openSessionOn(table)
        expect(session.expanding).toBe(true)
        const state = hydrated(table)
        const choices = buildChoices(state, RailroadId.PA, 0)
        expect(choices.length).toBeGreaterThan(0)
        expect(session.buildTargets).toEqual(
            choices.map((hexId) => ({ hexId, cost: buildCost(state, RailroadId.PA, hexId) }))
        )
        expect(session.expansion).toEqual({
            railroadId: RailroadId.PA,
            tracksLeft: 3,
            treasury: 7,
            income: 7
        })
        expect(session.ledgerMarks.get(RailroadId.PA)).toBe(LedgerMark.Building)
    })

    it('builds the hex tapped as its own action, ends the expansion, and refuses a hex not offered', async () => {
        const session = await openSessionOn(expandingTable())
        const [target] = session.buildTargets
        assertExists(target, 'A hex is offered')
        const apply = spyOnApply()
        await session.buildTrack('chicago')
        await session.buildTrack(target.hexId)
        await session.endExpansion()
        expect(sent(apply)).toMatchObject([
            { type: ActionType.BuildTrack, hexId: target.hexId },
            { type: ActionType.EndExpansion }
        ])
    })

    it('counts the tracks left after one is built', async () => {
        let table = expandingTable()
        const [hexId] = buildChoices(hydrated(table), RailroadId.PA, 0)
        assertExists(hexId, 'PA can build')
        table = act(table, { type: ActionType.BuildTrack, hexId })
        const session = await openSessionOn(table)
        expect(session.expansion?.tracksLeft).toBe(2)
    })

    it('lets Undo take back the railroad chosen and each track built, within the turn', async () => {
        let table = expandingTable()
        expect((await openSessionOn(table)).undoableAction?.type).toBe(ActionType.Expand)
        const [hexId] = buildChoices(hydrated(table), RailroadId.PA, 0)
        assertExists(hexId, 'PA can build')
        table = act(table, { type: ActionType.BuildTrack, hexId })
        expect((await openSessionOn(table)).undoableAction?.type).toBe(ActionType.BuildTrack)
    })
})

describe('a save in flight', () => {
    it('offers no hex and sends no End expansion until a track’s save lands, then offers the next', async () => {
        const { session, release } = await openSessionHoldingSaves(expandingTable())
        const [target] = session.buildTargets
        assertExists(target, 'A hex is offered')
        const saving = session.buildTrack(target.hexId)
        expect(session.busy).toBe(true)
        expect(session.canAct).toBe(false)
        expect(session.buildTargets).toEqual([])
        expect(session.expansion?.railroadId).toBe(RailroadId.PA)
        const apply = spyOnApply()
        await session.endExpansion()
        expect(apply).not.toHaveBeenCalled()
        apply.mockRestore()
        release()
        await saving
        await session.waitForVisibleTransitionSettled()
        expect(session.busy).toBe(false)
        expect(session.canAct).toBe(true)
        expect(session.expansion?.tracksLeft).toBe(2)
        expect(session.buildTargets.length).toBeGreaterThan(0)
    })

    it('changes no staged Decision while a save is in flight, and stages one once it lands', async () => {
        const { session, release } = await openSessionHoldingSaves(openedTable())
        session.chooseDecision(Decision.Development)
        const saving = session.develop()
        expect(session.busy).toBe(true)
        expect(session.choosingDecision).toBe(true)
        expect(session.stagedDecision).toBe(Decision.Development)
        session.chooseDecision(Decision.Expansion)
        expect(session.stagedDecision).toBe(Decision.Development)
        release()
        await saving
        await session.waitForVisibleTransitionSettled()
        expect(session.myPlayerId).not.toBe(seatId('Dana'))
        expect(session.stagedDecision).toBeUndefined()
        session.chooseDecision(Decision.Expansion)
        expect(session.stagedDecision).toBe(Decision.Expansion)
    })

    it('sends no bid or pass while the last bid’s save is in flight, and takes a pass once it lands', async () => {
        const { session, release } = await openSessionHoldingSaves(startTable(4))
        const opening = session.auction
        assertExists(opening, 'The PA auction is open')
        const saving = session.placeBid(opening.smallestBid)
        expect(session.busy).toBe(true)
        expect(session.bidding).toBe(true)
        expect(session.myPlayerId).not.toBe(seatId('Dana'))
        const apply = spyOnApply()
        await session.placeBid(opening.smallestBid + 1)
        await session.passBid()
        expect(apply).not.toHaveBeenCalled()
        release()
        await saving
        await session.waitForVisibleTransitionSettled()
        await session.passBid()
        expect(sent(apply)).toMatchObject([{ type: ActionType.PassBid }])
    })

    it('pops a staged Decision with Undo even while the session is busy, as a local step', async () => {
        const session = await decisionSession()
        session.chooseDecision(Decision.Expansion)
        session.processingActions = true
        await session.undo()
        expect(session.stagedDecision).toBeUndefined()
        session.processingActions = false
    })
})

describe('picks on the map', () => {
    it('offers the build step’s hexes while a railroad builds, and keeps the step through a save in flight', async () => {
        const { session, release } = await openSessionHoldingSaves(expandingTable())
        expect(session.pickStep).toBe(PickStep.Build)
        expect(session.picks).toEqual(session.buildTargets.map((target) => target.hexId))
        expect(session.picks.length).toBeGreaterThan(0)
        const [pick] = session.picks
        assertExists(pick, 'A hex is offered')
        const saving = session.buildTrack(pick)
        expect(session.picks).toEqual([])
        expect(session.pickStep).toBe(PickStep.Build)
        release()
        await saving
    })

    it('offers the development step’s hexes once Development is staged, and none before', async () => {
        const table = edited(openedTable(), (state) => {
            state.railroad(RailroadId.NYC).track.push('albany')
        })
        const session = await decisionSession(table)
        expect(session.pickStep).toBeUndefined()
        expect(session.picks).toEqual([])
        session.chooseDecision(Decision.Development)
        expect(session.pickStep).toBe(PickStep.Develop)
        expect(session.picks).toEqual(session.developTargets.map((target) => target.hexId))
        expect(session.picks.length).toBeGreaterThan(0)
    })

    it('keeps the build step while the session is busy, and names none in an auction', async () => {
        const session = await openSessionOn(expandingTable())
        expect(session.pickStep).toBe(PickStep.Build)
        session.processingActions = true
        expect(session.pickStep).toBe(PickStep.Build)
        session.processingActions = false
        const watcher = await openSessionOn(startTable(4))
        expect(watcher.pickStep).toBeUndefined()
    })
})
