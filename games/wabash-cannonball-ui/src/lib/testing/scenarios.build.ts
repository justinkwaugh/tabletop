import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createGameFork, scenarioJson } from '@tabletop/common'
import {
    DECISION_STEPS_TO_END,
    Decision,
    EndCondition,
    HexKind,
    MAP_HEXES,
    MachineState,
    holdsShare,
    RAILROAD_IDS,
    RailroadId,
    ShareAuctionKind,
    WabashRuntime,
    isPayGeneralDividends,
    occupants,
    offerableRailroads,
    type HydratedWabashGameState
} from '@tabletop/wabash-cannonball'
import {
    LEANS_TO_EXPANSION,
    RACES_TO_CHICAGO,
    SPENDS_TRACK,
    meetsAt,
    tableWhere,
    type Policy
} from './randomPlayer.js'
import type { PlayedTable } from './sessionHarness.js'

// Writes the harness's scenarios from games of scripted seats, every move played through the
// engine. The unit tests leave it out; write them again, after a change to the state or an
// action, with `pnpm exec vitest run --config vitest.scenarios.config.ts`. The Playwright specs
// open them by name, and model/scenarioFiles.spec.ts replays each through the engine.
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
        runtime: WabashRuntime,
        name: title
    })
    writeFileSync(new URL(`${slug}.json`, folder), scenarioJson(scenario))
}

const CITY_KINDS: readonly HexKind[] = [HexKind.City, HexKind.IndustrialCity, HexKind.Chicago]

// The most railroads any one city holds.
function mostInOneCity(state: HydratedWabashGameState): number {
    return Math.max(
        ...MAP_HEXES.filter((hex) => CITY_KINDS.includes(hex.kind)).map(
            (hex) => occupants(state, hex.id).length
        )
    )
}

function lastDividends(table: PlayedTable) {
    const last = table.actions.at(-1)
    return isPayGeneralDividends(last) ? last.metadata : undefined
}

// The opening PA auction with a bid and a pass, waiting on a seat that did not open it.
function openingAuction(): PlayedTable {
    return tableWhere((_table, state) => {
        const auction = state.shareAuction
        if (!auction || auction.kind !== ShareAuctionKind.Initial) return false
        const seats = auction.bidding.participants
        return (
            auction.railroadId === RailroadId.PA &&
            seats.some((seat) => seat.passed) &&
            seats.some((seat) => seat.bid !== undefined) &&
            state.bidding().currentBidderId !== auction.bidding.auctioneerId
        )
    })
}

// A Decision to choose with four railroads in one city: every seat heads for Harrisburg.
function sharedCity(): PlayedTable {
    return tableWhere(
        (_table, state) =>
            state.machineState === MachineState.ChoosingDecision && mostInOneCity(state) >= 4,
        meetsAt('harrisburg')
    )
}

// The Wabash auction just opened, after a railroad's first entry into Chicago.
function chicagoAndTheWabash(): PlayedTable {
    return tableWhere((_table, state) => {
        const auction = state.shareAuction
        return (
            auction?.kind === ShareAuctionKind.Wabash &&
            auction.bidding.participants.every((seat) => seat.bid === undefined && !seat.passed)
        )
    }, RACES_TO_CHICAGO)
}

// General Dividends paid with every railroad paying, the markers back at Start and Detroit
// stepping, the next player choosing a Decision.
function generalDividends(): PlayedTable {
    return tableWhere((table, state) => {
        const paid = lastDividends(table)
        return (
            paid?.detroitStep !== undefined &&
            paid.payouts.length >= 4 &&
            state.machineState === MachineState.ChoosingDecision
        )
    })
}

// Capitalization at End, the seat on the clock choosing one of the other two Decisions.
function decisionAtEnd(): PlayedTable {
    return tableWhere(
        (_table, state) =>
            state.machineState === MachineState.ChoosingDecision &&
            state.decisions[Decision.Capitalization] ===
                DECISION_STEPS_TO_END[Decision.Capitalization]
    )
}

// A Decision to choose with Capitalization open and a share of every railroad to offer, the
// Wabash among them: the most offers the Capitalization row shows.
function fiveSharesToOffer(): PlayedTable {
    return tableWhere(
        (_table, state) =>
            state.machineState === MachineState.ChoosingDecision &&
            state.decisions[Decision.Capitalization] !==
                DECISION_STEPS_TO_END[Decision.Capitalization] &&
            offerableRailroads(state).length === RAILROAD_IDS.length
    )
}

// A Decision to choose with Expansion open and the seat on the clock holding a share of every
// railroad, the Wabash among them: the most railroads the Expansion row shows.
function fiveRailroadsToBuild(): PlayedTable {
    return tableWhere(
        (_table, state) =>
            state.machineState === MachineState.ChoosingDecision &&
            state.decisions[Decision.Expansion] !== DECISION_STEPS_TO_END[Decision.Expansion] &&
            state.railroads.every((railroad) => holdsShare(railroad, state.turnPlayerId())),
        RACES_TO_CHICAGO
    )
}

// A railroad's expansion under way: the seat on the clock is placing track.
function expansion(): PlayedTable {
    return tableWhere((_table, state) => state.machineState === MachineState.Expanding)
}

const ENDS: Record<EndCondition, Policy> = {
    [EndCondition.TrackBuilt]: SPENDS_TRACK,
    [EndCondition.SharesSold]: {
        ...LEANS_TO_EXPANSION,
        decisions: {
            [Decision.Capitalization]: 3,
            [Decision.Development]: 1,
            [Decision.Expansion]: 1
        },
        offerShare: 1,
        developHex: 0.2
    },
    [EndCondition.DevelopmentCubes]: {
        ...LEANS_TO_EXPANSION,
        decisions: {
            [Decision.Capitalization]: 1,
            [Decision.Development]: 3,
            [Decision.Expansion]: 2
        },
        offerShare: 0.3,
        developHex: 1
    },
    [EndCondition.DetroitDeveloped]: {
        ...LEANS_TO_EXPANSION,
        decisions: {
            [Decision.Capitalization]: 1,
            [Decision.Development]: 1,
            [Decision.Expansion]: 1
        },
        offerShare: 0,
        developHex: 0,
        detroitFirst: true,
        expandRailroad: 0
    }
}

// A finished game that this condition ended, alone where the games reach that.
function gameEnd(condition: EndCondition): PlayedTable {
    const endedBy = (table: PlayedTable, only: boolean) => {
        const ended = lastDividends(table)?.endConditions ?? []
        return ended.includes(condition) && (!only || ended.length === 1)
    }
    try {
        return tableWhere((table) => endedBy(table, true), ENDS[condition])
    } catch {
        return tableWhere((table) => endedBy(table, false), ENDS[condition])
    }
}

describe('the harness scenarios', () => {
    it('writes a scenario for each position the table must show', { timeout: 900_000 }, () => {
        mkdirSync(folder, { recursive: true })
        save('opening-auction', openingAuction())
        save('shared-city', sharedCity())
        save('chicago-and-the-wabash-auction', chicagoAndTheWabash())
        save('general-dividends', generalDividends())
        save('expansion', expansion())
        save('decision-at-end', decisionAtEnd())
        save('five-shares-to-offer', fiveSharesToOffer())
        save('five-railroads-to-build', fiveRailroadsToBuild())
        save('game-end-track-built', gameEnd(EndCondition.TrackBuilt))
        save('game-end-shares-sold', gameEnd(EndCondition.SharesSold))
        save('game-end-development-cubes', gameEnd(EndCondition.DevelopmentCubes))
        save('game-end-detroit-developed', gameEnd(EndCondition.DetroitDeveloped))
        expect(true).toBe(true)
    })
})
