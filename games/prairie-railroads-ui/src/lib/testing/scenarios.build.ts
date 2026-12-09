import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createGameFork, scenarioJson, type GameAction } from '@tabletop/common'
import {
    AuctionKind,
    CardKind,
    HydratedDelegateBuild,
    INITIAL_OFFERING,
    isRollGrowth,
    MachineState,
    PrairieRuntime,
    type HydratedPrairieGameState
} from '@tabletop/prairie-railroads'
import {
    calledTable,
    cardChoiceTable,
    drawnBuildTable,
    drawnEndTable,
    freeBuildTable,
    growthChoiceTable,
    loneRailroadTable,
    outOfCardsTable,
    playedEndTable,
    railroadChoiceTable,
    scriptedTableWhere,
    shareOfferTable,
    tableWhere,
    tiedFinishedTable,
    westernBuildTable,
    type PlayedTable
} from './sessionHarness.js'

// Writes the harness's scenarios, one per verification scenario of the UI contract, from games
// of random legal moves. The unit tests leave it out; write them again, after a change to the
// state or an action, with `pnpm exec vitest run --config vitest.scenarios.config.ts`. The
// Playwright specs open them by name.
// Through a variable, so Vite does not take the URL for an asset import.
const here = import.meta.url
const folder = new URL('../../scenarios/', here)

function save(slug: string, table: PlayedTable) {
    const title = slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ')
    const scenario = createGameFork({
        game: table.game,
        state: table.state,
        actions: table.actions,
        actionIndex: table.actions.length - 1,
        runtime: PrairieRuntime,
        name: title
    })
    writeFileSync(new URL(`${slug}.json`, folder), scenarioJson(scenario))
}

function bidding(state: HydratedPrairieGameState, kind: AuctionKind): boolean {
    return state.machineState === MachineState.Bidding && state.auction?.kind === kind
}

// The opening auction with a bid made and a pass, waiting on a seat that did not open it.
function initialAuctionTable(): PlayedTable {
    return tableWhere(
        (state) => {
            const auction = state.auction
            if (!auction || !bidding(state, AuctionKind.InitialOffering)) {
                return false
            }
            const seats = auction.bidding.participants
            return (
                auction.railroadId === INITIAL_OFFERING[0] &&
                seats.some((seat) => seat.passed) &&
                seats.some((seat) => seat.bid !== undefined) &&
                state.bidding().currentBidderId !== auction.bidding.auctioneerId
            )
        },
        [4]
    )
}

function cardChoiceWhere(holds: (state: HydratedPrairieGameState) => boolean): PlayedTable {
    return tableWhere(
        (state) => state.machineState === MachineState.ChoosingCard && holds(state),
        [4]
    )
}

// The roll grew the chart row's primary city, and some railroad's income rose with it.
function grewWithGains(state: HydratedPrairieGameState, actions: readonly GameAction[]): boolean {
    const roll = actions.findLast((action) => isRollGrowth(action))
    const dice = isRollGrowth(roll) ? roll.metadata?.dice : undefined
    if (!state.growth || !dice) {
        return false
    }
    const cityId = state.map.growthRow(dice[0] * 10 + dice[1]).primaryId
    return state.grown.includes(cityId) && state.growthIncomeGains(cityId).length > 0
}

// A Construct Track's roll grew its primary city, raising some railroad's income, and the player
// picks the railroad to build.
function growthResultTable(): PlayedTable {
    return tableWhere(
        (state, actions) =>
            state.machineState === MachineState.ConstructingTrack &&
            state.isReadyToBuild() &&
            state.growth?.choiceOwed === false &&
            grewWithGains(state, actions) &&
            !HydratedDelegateBuild.canDelegate(state, state.turnPlayerId()) &&
            state.builderRailroads(state.turnPlayerId(), state.buildsSingleOnly()).length > 1,
        [4]
    )
}

// A drawn Offer Stock, which offers only the railroads with the most unsold shares.
function drawnOfferTable(): PlayedTable {
    return tableWhere(
        (state) =>
            state.machineState === MachineState.OfferingStock &&
            state.cardInPlay?.drawn === true &&
            state.shareOffers(state.turnPlayerId()).length > 0,
        [4]
    )
}

// The player hands the build to one of several railroads; one has tied controllers and more
// than one segment to build, so its builder chooses.
function delegationTable(): PlayedTable {
    return tableWhere((state) => {
        if (
            state.machineState !== MachineState.ConstructingTrack ||
            !state.isReadyToBuild() ||
            !HydratedDelegateBuild.canDelegate(state, state.turnPlayerId())
        ) {
            return false
        }
        const railroads = state.buildableRailroads(state.buildsSingleOnly())
        return (
            railroads.length > 1 &&
            railroads.some(
                (railroadId) =>
                    state.controllers(railroadId).length > 1 &&
                    state.singleBuilds(railroadId).length > 1
            )
        )
    })
}

// An Offer Stock auction opened with a bid, waiting on another seat.
function offerAuctionTable(own: boolean): PlayedTable {
    return tableWhere(
        (state) => {
            const auction = state.auction
            if (!auction || !bidding(state, AuctionKind.OfferStock)) {
                return false
            }
            return (
                (auction.sellerId !== undefined) === own &&
                auction.bidding.participants.some((seat) => seat.bid !== undefined) &&
                state.bidding().currentBidderId !== auction.bidding.auctioneerId
            )
        },
        [4]
    )
}

describe('the harness scenarios', () => {
    it('writes a scenario for each verification scenario', { timeout: 600_000 }, () => {
        mkdirSync(folder, { recursive: true })
        save('initial-auction', initialAuctionTable())
        save('free-first-segment', freeBuildTable())
        save('choose-a-card', cardChoiceTable())
        save(
            'choose-a-card-without-pay-dividends',
            cardChoiceWhere(
                (state) =>
                    state.getPlayerState(state.turnPlayerId()).hand[CardKind.PayDividends] === 0 &&
                    !state.drawDeck.isEmpty()
            )
        )
        // Random games seldom empty the deck with cards still held; the scripted player
        // aiming at the out-of-cards end does.
        save(
            'choose-a-card-with-the-deck-empty',
            scriptedTableWhere(
                (state) =>
                    state.machineState === MachineState.ChoosingCard &&
                    state.drawDeck.isEmpty() &&
                    state.heldCardKinds(state.turnPlayerId()).length > 0,
                [4]
            )
        )
        save('growth-result', growthResultTable())
        save('growth-fallback', growthChoiceTable())
        save('railroad-choice', railroadChoiceTable())
        save('build-targets', westernBuildTable())
        save('drawn-construct-track', drawnBuildTable())
        save('double-build', loneRailroadTable())
        save('delegation', delegationTable())
        save('offer-stock-own-card', shareOfferTable())
        save('offer-stock-drawn-card', drawnOfferTable())
        save('offer-stock-auction', offerAuctionTable(false))
        save('own-share-auction', offerAuctionTable(true))
        save('game-end', drawnEndTable())
        save('game-end-on-a-played-card', playedEndTable())
        save('game-end-out-of-cards', outOfCardsTable())
        save('game-end-tied', tiedFinishedTable())
        save('game-called', calledTable())
        expect(true).toBe(true)
    })
})
