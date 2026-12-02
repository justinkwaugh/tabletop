import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { GameSession } from '@tabletop/frontend-components'
import { ActionType, INITIAL_OFFERING, MachineState } from '@tabletop/prairie-railroads'
import {
    cardChoiceTable,
    disposeSessions,
    drawnBuildTable,
    freeBuildTable,
    growthChoiceTable,
    initialOfferingTable,
    loneRailroadTable,
    openAtStartingCity,
    openSessionHoldingSaves,
    openSessionOn,
    openStartingCityTable,
    railroadChoiceTable,
    singleBuildTable,
    singlesStartingNoDouble,
    shareOfferTable,
    tiedDelegationTable,
    westernBuildTable
} from '$lib/testing/sessionHarness.js'
import type { PrairieGameSession } from './session.svelte.js'

afterEach(() => {
    disposeSessions()
    vi.restoreAllMocks()
})

function spyOnActionUndo() {
    return vi.spyOn(GameSession.prototype, 'undoCommittedAction').mockResolvedValue()
}

function spyOnApply(session: PrairieGameSession) {
    return vi.spyOn(session, 'applyAction').mockResolvedValue(undefined)
}

// Picks the railroad of the first double build open to the turn player and stages its first
// segment.
async function stageDoubleStart(session: PrairieGameSession) {
    const railroadId = session.buildRailroadOptions.find(
        (option) => session.gameState.doubleBuilds(option).length > 0
    )
    assertExists(railroadId, 'Some railroad may make a double build')
    if (session.selectedRailroad !== railroadId) {
        session.selectRailroad(railroadId)
    }
    const [[first]] = session.gameState.doubleBuilds(railroadId)
    await session.clickLink(first)
    expect(session.firstLink).toBe(first)
    return { railroadId, first }
}

describe('building with a choice of railroads', () => {
    it('offers the railroads the player controls and stages nothing until one is picked', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const playerId = session.gameState.turnPlayerId()
        expect(session.myPlayerId).toBe(playerId)
        expect(session.delegating).toBe(false)
        expect(session.railroadChoices.toSorted()).toEqual(
            session.gameState.builderRailroads(playerId, false).toSorted()
        )
        expect(session.railroadChoices.length).toBeGreaterThan(1)
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.linkTargets).toEqual([])
        expect(session.westernTargets).toEqual([])
        expect(session.hasLocalSelection).toBe(false)
    })

    it('offers the picked railroad its single segments and double-build starts', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const [railroadId] = session.railroadChoices
        session.selectRailroad(railroadId)
        expect(session.selectedRailroad).toBe(railroadId)
        expect(session.buildingRailroad).toBe(railroadId)
        expect(session.linkTargets.toSorted()).toEqual(
            session.gameState.singleBuilds(railroadId).toSorted()
        )
    })

    it('Undo steps back through the first segment, then the railroad, before undoing an action', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const actionUndo = spyOnActionUndo()
        const { railroadId } = await stageDoubleStart(session)

        await session.undo()
        expect(session.firstLink).toBeUndefined()
        expect(session.selectedRailroad).toBe(railroadId)
        expect(actionUndo).not.toHaveBeenCalled()

        await session.undo()
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
        expect(actionUndo).not.toHaveBeenCalled()

        await session.undo()
        expect(actionUndo).toHaveBeenCalledTimes(1)
    })

    it('picking another railroad clears the segment staged for the first', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const { railroadId } = await stageDoubleStart(session)
        const other = session.buildRailroadOptions.find((option) => option !== railroadId)
        assertExists(other, 'Another railroad is on offer')

        session.selectRailroad(other)
        expect(session.selectedRailroad).toBe(other)
        expect(session.firstLink).toBeUndefined()
    })

    it('withdraws the choice once a railroad is picked, and Undo offers it again', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const choices = session.railroadChoices
        session.selectRailroad(choices[0])
        expect(session.railroadChoices).toEqual([])
        await session.undo()
        expect(session.railroadChoices).toEqual(choices)
    })

    it('ignores a railroad that is not on offer', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const outside = session.gameState.railroads
            .map((railroad) => railroad.id)
            .find((railroadId) => !session.railroadChoices.includes(railroadId))
        assertExists(outside, 'Some railroad is not on offer')
        session.selectRailroad(outside)
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })
})

describe('a double build', () => {
    it('stages a double-build start and offers only the segments that complete it', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const apply = spyOnApply(session)
        const { railroadId, first } = await stageDoubleStart(session)
        const seconds = session.gameState
            .doubleBuilds(railroadId)
            .filter(([start]) => start === first)
            .map(([, second]) => second)
        expect(apply).not.toHaveBeenCalled()
        expect(session.linkTargets.toSorted()).toEqual([first, ...seconds].toSorted())
        expect(session.westernTargets).toEqual([])

        await session.clickLink(seconds[0])
        expect(apply).toHaveBeenCalledTimes(1)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId,
            linkIds: [first, seconds[0]]
        })
    })

    it('pressing the staged first segment again deselects it', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const apply = spyOnApply(session)
        const { railroadId, first } = await stageDoubleStart(session)

        await session.clickLink(first)
        expect(session.firstLink).toBeUndefined()
        expect(session.selectedRailroad).toBe(railroadId)
        expect(apply).not.toHaveBeenCalled()
    })

    it('builds the staged first segment alone on request', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const apply = spyOnApply(session)
        const { railroadId, first } = await stageDoubleStart(session)

        await session.buildFirstLinkAlone()
        expect(apply).toHaveBeenCalledTimes(1)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId,
            linkIds: [first]
        })
    })

    it('shows the game as if the staged first segment were built', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        expect(session.shownState).toBe(session.gameState)
        const { railroadId, first } = await stageDoubleStart(session)
        const before = session.gameState.income(railroadId)

        expect(session.shownState.track).toContainEqual({ linkId: first, railroadId })
        expect(session.shownState.income(railroadId) - before).toBe(
            session.gameState.buildIncomeGain(first)
        )
        expect(session.gameState.income(railroadId)).toBe(before)

        await session.undo()
        expect(session.shownState).toBe(session.gameState)
    })

    it('builds a segment that starts no double build at once', async () => {
        const session = await openSessionOn(singleBuildTable())
        const apply = spyOnApply(session)
        const railroadId = session.railroadChoices.find(
            (choice) => singlesStartingNoDouble(session.gameState, choice).length > 0
        )
        assertExists(railroadId, 'Some railroad may build a segment that starts no double build')
        session.selectRailroad(railroadId)
        const [lone] = singlesStartingNoDouble(session.gameState, railroadId)
        const single = session.linkTargets.find((linkId) => linkId === lone)
        assertExists(single, 'The segment is lit')

        await session.clickLink(single)
        expect(session.firstLink).toBeUndefined()
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId,
            linkIds: [single]
        })
    })
})

describe('building through a lone railroad', () => {
    it('picks the railroad itself, so Undo with nothing staged undoes an action', async () => {
        const session = await openSessionOn(loneRailroadTable())
        const actionUndo = spyOnActionUndo()
        const [railroadId] = session.buildRailroadOptions
        expect(session.selectedRailroad).toBe(railroadId)
        expect(session.railroadChoices).toEqual([])
        expect(session.hasLocalSelection).toBe(false)

        await session.undo()
        expect(actionUndo).toHaveBeenCalledTimes(1)
    })

    it('Undo drops a staged first segment and keeps the railroad', async () => {
        const session = await openSessionOn(loneRailroadTable())
        const actionUndo = spyOnActionUndo()
        const { railroadId } = await stageDoubleStart(session)

        await session.undo()
        expect(session.firstLink).toBeUndefined()
        expect(session.selectedRailroad).toBe(railroadId)
        expect(actionUndo).not.toHaveBeenCalled()
    })
})

describe('building out of a railroad’s starting city', () => {
    it('lights no second segment out of the start city its free first segment left', async () => {
        const session = await openSessionOn(openStartingCityTable())
        const railroadId = session.buildRailroadOptions.find(
            (option) => openAtStartingCity(session.gameState, option).length > 0
        )
        assertExists(railroadId, 'A railroad whose starting city has an open segment')
        if (session.selectedRailroad !== railroadId) {
            session.selectRailroad(railroadId)
        }
        const barred = openAtStartingCity(session.gameState, railroadId)
        expect(barred.length).toBeGreaterThan(0)
        expect(session.linkTargets.filter((linkId) => barred.includes(linkId))).toEqual([])
        const seconds = session.gameState.doubleBuilds(railroadId).flat()
        expect(seconds.filter((linkId) => barred.includes(linkId))).toEqual([])
    })
})

describe('building from a drawn Construct Track', () => {
    it('lights single segments only, with no Western Build box', async () => {
        const session = await openSessionOn(drawnBuildTable())
        const railroadId = session.selectedRailroad
        assertExists(railroadId, 'The lone railroad is picked')
        expect(session.linkTargets).toEqual(session.gameState.singleBuilds(railroadId))
        expect(session.westernTargets).toEqual([])
    })

    it('builds a segment that could start a double build at once, with no second stage', async () => {
        const session = await openSessionOn(drawnBuildTable())
        const apply = spyOnApply(session)
        const railroadId = session.selectedRailroad
        assertExists(railroadId, 'The lone railroad is picked')
        const [[first]] = session.gameState.doubleBuilds(railroadId)
        await session.clickLink(first)
        expect(session.firstLink).toBeUndefined()
        expect(apply).toHaveBeenCalledOnce()
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId,
            linkIds: [first]
        })
    })
})

describe('handing the build to another railroad', () => {
    it('offers every railroad able to build and no segment', async () => {
        const session = await openSessionOn(tiedDelegationTable())
        expect(session.delegating).toBe(true)
        expect(session.railroadChoices.toSorted()).toEqual(
            session.gameState.buildableRailroads(session.gameState.buildsSingleOnly()).toSorted()
        )
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.linkTargets).toEqual([])
        expect(session.westernTargets).toEqual([])
        expect(session.buildingRailroad).toBeUndefined()
    })

    it('hands a railroad with one controller over at once', async () => {
        const session = await openSessionOn(tiedDelegationTable())
        const apply = spyOnApply(session)
        const railroadId = session.railroadChoices.find(
            (option) => session.gameState.controllers(option).length === 1
        )
        assertExists(railroadId, 'Some railroad has one controller')

        session.selectRailroad(railroadId)
        await Promise.resolve()
        expect(session.hasLocalSelection).toBe(false)
        expect(apply).toHaveBeenCalledTimes(1)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.DelegateBuild,
            railroadId,
            builderId: session.gameState.controllers(railroadId)[0]
        })
    })

    it('asks which of tied controllers builds, then hands the railroad to them', async () => {
        const session = await openSessionOn(tiedDelegationTable())
        const apply = spyOnApply(session)
        const railroadId = session.railroadChoices.find(
            (option) => session.gameState.controllers(option).length > 1
        )
        assertExists(railroadId, 'Some railroad has tied controllers')

        session.selectRailroad(railroadId)
        expect(session.selectedRailroad).toBe(railroadId)
        expect(session.delegateBuilders).toEqual(session.gameState.controllers(railroadId))
        expect(session.railroadChoices).toEqual([])
        expect(apply).not.toHaveBeenCalled()

        const builderId = session.delegateBuilders[1]
        await session.delegateBuild(builderId)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.DelegateBuild,
            railroadId,
            builderId
        })
    })

    it('Undo drops the tied railroad before undoing an action', async () => {
        const session = await openSessionOn(tiedDelegationTable())
        const actionUndo = spyOnActionUndo()
        const railroadId = session.railroadChoices.find(
            (option) => session.gameState.controllers(option).length > 1
        )
        assertExists(railroadId, 'Some railroad has tied controllers')
        session.selectRailroad(railroadId)

        await session.undo()
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.delegateBuilders).toEqual([])
        expect(actionUndo).not.toHaveBeenCalled()

        await session.undo()
        expect(actionUndo).toHaveBeenCalledTimes(1)
    })
})

describe('a free first segment', () => {
    it('offers the new shareholder the free segments and builds the one pressed', async () => {
        const session = await openSessionOn(freeBuildTable())
        const apply = spyOnApply(session)
        const due = session.gameState.freeBuild
        assertExists(due, 'A free build is due')
        expect(session.buildingRailroad).toBe(due.railroadId)
        expect(session.linkTargets.toSorted()).toEqual(
            session.gameState.freeFirstLinks(due.railroadId).toSorted()
        )

        await session.clickLink(session.linkTargets[0])
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId: due.railroadId,
            linkIds: [session.linkTargets[0]]
        })
    })
})

describe('a Western Build', () => {
    it('offers the picked railroad its open boxes and builds the one pressed', async () => {
        const session = await openSessionOn(westernBuildTable())
        const apply = spyOnApply(session)
        const [choice] = session.gameState.westernBuildChoices(session.gameState.turnPlayerId())
        if (session.selectedRailroad !== choice.railroadId) {
            session.selectRailroad(choice.railroadId)
        }
        expect(session.westernTargets.toSorted()).toEqual(
            session.gameState.westernBuildOptions(choice.railroadId).toSorted()
        )

        await session.buildWesternBuild(choice.boxId)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.BuildWesternBuild,
            railroadId: choice.railroadId,
            boxId: choice.boxId
        })
    })
})

describe('choosing a card', () => {
    it('offers the cards in hand and the Draw deck, and plays the one pressed', async () => {
        const session = await openSessionOn(cardChoiceTable())
        const apply = spyOnApply(session)
        const playerId = session.gameState.turnPlayerId()
        expect(session.cardChoices).toEqual(session.gameState.heldCardKinds(playerId))
        expect(session.mayDraw).toBe(true)

        const [kind] = session.cardChoices
        await session.playCard(kind)
        expect(apply.mock.calls[0][0]).toMatchObject({ type: ActionType.PlayCard, kind })
    })

    it('draws a card on request', async () => {
        const session = await openSessionOn(cardChoiceTable())
        const apply = spyOnApply(session)

        await session.drawCard()
        expect(apply.mock.calls[0][0]).toMatchObject({ type: ActionType.DrawCard })
    })

    it('offers nothing outside the card choice', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        expect(session.cardChoices).toEqual([])
        expect(session.mayDraw).toBe(false)
    })
})

describe('choosing the growth city', () => {
    it('offers the cities that may grow and grows the one pressed', async () => {
        const session = await openSessionOn(growthChoiceTable())
        const apply = spyOnApply(session)
        expect(session.gameState.machineState).toBe(MachineState.ChoosingGrowth)
        expect(session.growthTargets).toEqual(session.gameState.growthChoices())
        expect(session.growthTargets.length).toBeGreaterThan(1)

        const [cityId] = session.growthTargets
        await session.chooseGrowth(cityId)
        expect(apply.mock.calls[0][0]).toMatchObject({ type: ActionType.ChooseGrowth, cityId })
    })
})

describe('offering stock', () => {
    it('offers the treasury and own shares the player may sell, and offers the one pressed', async () => {
        const session = await openSessionOn(shareOfferTable())
        const apply = spyOnApply(session)
        expect(session.shareOffers).toEqual(
            session.gameState.shareOffers(session.gameState.turnPlayerId())
        )
        const own = session.shareOffers.find((offer) => offer.ownShare)
        assertExists(own, 'An own share is on offer')

        await session.offerShare(own.railroadId, true)
        expect(apply.mock.calls[0][0]).toMatchObject({
            type: ActionType.OfferShare,
            railroadId: own.railroadId,
            ownShare: true
        })
    })
})

describe('bidding', () => {
    it('shows the auction with the railroads still to be offered', async () => {
        const session = await openSessionOn(initialOfferingTable(1))
        const view = session.auctionView
        assertExists(view, 'An auction is open')
        const auction = session.gameState.auction
        assertExists(auction, 'An auction is open')
        expect(session.bidding).toBe(true)
        expect(view.railroadId).toBe(auction.railroadId)
        expect(view.upcomingOfferings).toEqual(
            INITIAL_OFFERING.filter(
                (railroadId) =>
                    railroadId !== auction.railroadId && !session.gameState.isOpen(railroadId)
            )
        )
        expect(view.currentBidderId).toBe(session.myPlayerId)
        expect(view.smallestBid).toBe(session.gameState.smallestBid())
    })

    it('places the bid and the pass pressed', async () => {
        const session = await openSessionOn(initialOfferingTable(1))
        const apply = spyOnApply(session)
        const amount = session.gameState.smallestBid()

        await session.placeBid(amount)
        await session.passBid()
        expect(apply.mock.calls.map(([action]) => action)).toMatchObject([
            { type: ActionType.PlaceBid, amount },
            { type: ActionType.PassBid }
        ])
    })

    it('has nothing to show outside an auction', async () => {
        const session = await openSessionOn(cardChoiceTable())
        expect(session.auctionView).toBeUndefined()
        expect(session.bidding).toBe(false)
    })
})

describe('History View', () => {
    // History steps once the session has shown its first state.
    async function stepBack(session: PrairieGameSession) {
        await session.waitForVisibleTransitionSettled()
        await session.history.goToPreviousAction()
        await session.waitForVisibleTransitionSettled()
    }

    function targets(session: PrairieGameSession) {
        return [
            session.cardChoices,
            session.growthTargets,
            session.railroadChoices,
            session.linkTargets,
            session.westernTargets,
            session.delegateBuilders,
            session.shareOffers
        ]
    }

    // Positions whose last action can be stepped back over: a growth roll or a draw cannot.
    it('offers no targets while a past state is shown', async () => {
        for (const table of [freeBuildTable(), cardChoiceTable(), shareOfferTable()]) {
            const session = await openSessionOn(table)
            expect(targets(session).some((list) => list.length > 0)).toBe(true)

            await stepBack(session)
            expect(session.isViewingHistory).toBe(true)
            expect(session.canAct).toBe(false)
            for (const list of targets(session)) expect(list).toEqual([])
            expect(session.mayDraw).toBe(false)
        }
    })

    it('offers no bid while a past auction state is shown', async () => {
        const session = await openSessionOn(initialOfferingTable(1))
        expect(session.bidding).toBe(true)

        await stepBack(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.bidding).toBe(false)
    })
})

describe('a save in flight', () => {
    // Presses every control and target the session offers, all at once so the shown state cannot
    // change between them, and reads how many actions reached the platform and whether anything
    // is staged.
    async function pressEverything(session: PrairieGameSession) {
        const apply = spyOnApply(session)
        const presses: Promise<void>[] = []
        for (const kind of session.cardChoices) presses.push(session.playCard(kind))
        presses.push(session.drawCard())
        for (const cityId of session.growthTargets) presses.push(session.chooseGrowth(cityId))
        for (const railroadId of session.buildRailroadOptions) session.selectRailroad(railroadId)
        for (const builderId of session.delegateBuilders) {
            presses.push(session.delegateBuild(builderId))
        }
        for (const linkId of session.linkTargets) presses.push(session.clickLink(linkId))
        presses.push(session.buildFirstLinkAlone())
        for (const boxId of session.westernTargets) presses.push(session.buildWesternBuild(boxId))
        for (const offer of session.shareOffers) {
            presses.push(session.offerShare(offer.railroadId, offer.ownShare))
        }
        if (session.auctionView) presses.push(session.placeBid(session.auctionView.smallestBid))
        presses.push(session.passBid())
        const pressed = { sent: apply.mock.calls.length, staged: session.hasLocalSelection }
        await Promise.all(presses)
        apply.mockRestore()
        return pressed
    }

    // While a save is held: the panel keeps the seat's view, but nothing is offered as live, no
    // press is sent or staged, and Undo takes nothing back.
    async function expectInert(session: PrairieGameSession) {
        expect(session.busy).toBe(true)
        expect(session.myStep).toBe(true)
        expect(session.canAct).toBe(false)
        const staged = session.hasLocalSelection
        expect(await pressEverything(session)).toEqual({ sent: 0, staged })
        const actionUndo = spyOnActionUndo()
        const staging = session.hasLocalSelection
        const undoing = session.undo()
        expect(session.hasLocalSelection).toBe(staging)
        await undoing
        expect(actionUndo).not.toHaveBeenCalled()
        actionUndo.mockRestore()
    }

    // Presses a control whose save is held, and checks the table is inert both before and once
    // the state the press leads to is on show.
    async function holdSave(session: PrairieGameSession, press: () => Promise<void>) {
        const count = session.gameState.actionCount
        const saving = press()
        await expectInert(session)
        await vi.waitFor(() => expect(session.gameState.actionCount).toBeGreaterThan(count))
        await expectInert(session)
        return { saving }
    }

    async function land(saving: Promise<void>, release: () => void, session: PrairieGameSession) {
        release()
        await saving
        await session.waitForVisibleTransitionSettled()
        expect(session.busy).toBe(false)
        expect(session.canAct).toBe(true)
    }

    it('sends no bid or pass while a bid’s save is in flight, and takes the next bidder’s pass once it lands', async () => {
        const { session, release } = await openSessionHoldingSaves(initialOfferingTable(1))
        const bidder = session.myPlayerId
        const { saving } = await holdSave(session, () =>
            session.placeBid(session.gameState.smallestBid())
        )
        expect(session.bidding).toBe(true)
        expect(session.myPlayerId).not.toBe(bidder)

        await land(saving, release, session)
        const apply = spyOnApply(session)
        await session.passBid()
        expect(apply.mock.calls.map(([action]) => action)).toMatchObject([
            { type: ActionType.PassBid }
        ])
    })

    it('takes no press while a single segment’s save is in flight, and the next state’s once it lands', async () => {
        const { session, release } = await openSessionHoldingSaves(singleBuildTable())
        const railroadId = session.railroadChoices.find(
            (choice) => singlesStartingNoDouble(session.gameState, choice).length > 0
        )
        assertExists(railroadId, 'Some railroad may build a segment that starts no double build')
        session.selectRailroad(railroadId)
        const [single] = singlesStartingNoDouble(session.gameState, railroadId)
        const { saving } = await holdSave(session, () => session.clickLink(single))

        await land(saving, release, session)
        expect(session.gameState.track).toContainEqual({ linkId: single, railroadId })
        expect((await pressEverything(session)).sent).toBeGreaterThan(0)
    })

    it('takes no press while a double build’s save is in flight, and the next state’s once it lands', async () => {
        const { session, release } = await openSessionHoldingSaves(railroadChoiceTable())
        const { railroadId, first } = await stageDoubleStart(session)
        const second = session.linkTargets.find((linkId) => linkId !== first)
        assertExists(second, 'A second segment completes the double build')
        const { saving } = await holdSave(session, () => session.clickLink(second))

        await land(saving, release, session)
        expect(session.gameState.track).toEqual(
            expect.arrayContaining([
                { linkId: first, railroadId },
                { linkId: second, railroadId }
            ])
        )
        expect((await pressEverything(session)).sent).toBeGreaterThan(0)
    })

    it('stages no railroad or segment while busy, and keeps the staged ones through Undo', async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const actionUndo = spyOnActionUndo()
        session.processingActions = true
        session.selectRailroad(session.railroadChoices[0])
        expect(session.selectedRailroad).toBeUndefined()
        expect(session.railroadChoices.length).toBeGreaterThan(1)

        session.processingActions = false
        const { railroadId, first } = await stageDoubleStart(session)
        session.processingActions = true
        await session.clickLink(first)
        expect(session.firstLink).toBe(first)
        await session.undo()
        expect(session.firstLink).toBe(first)
        expect(session.selectedRailroad).toBe(railroadId)
        expect(actionUndo).not.toHaveBeenCalled()

        session.processingActions = false
        await session.undo()
        expect(session.firstLink).toBeUndefined()
    })
})
