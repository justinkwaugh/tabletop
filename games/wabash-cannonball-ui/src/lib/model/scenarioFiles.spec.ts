import { describe, expect, it } from 'vitest'
import { ActionSource, GameEngine, GameStatus, type Game, type GameAction } from '@tabletop/common'
import {
    DECISION_STEPS_TO_END,
    Decision,
    EndCondition,
    HydratedWabashGameState,
    MachineState,
    ShareAuctionKind,
    WabashGameStateValidator,
    WabashRuntime,
    generalDividendPerShare,
    isPayGeneralDividends,
    occupants,
    offerableRailroads,
    MAP_HEXES,
    RAILROAD_IDS,
    type WabashGameState
} from '@tabletop/wabash-cannonball'
import { expansionSummary } from '$lib/utils/expansionSummary.js'
import { entryActions, historyEntries } from '$lib/utils/history.js'
import { ticketView } from '$lib/utils/tickets.js'

type ScenarioFile = { game: Game; state: WabashGameState; actions: GameAction[] }

// Every scenario the harness offers, read by Vite's glob rather than from the file system.
const files = import.meta.glob<ScenarioFile>('../../scenarios/*.json', {
    eager: true,
    import: 'default'
})
const scenarios = Object.entries(files).map(([path, file]): [string, ScenarioFile] => [
    path.replace(/^.*\//, '').replace(/\.json$/, ''),
    file
])

const engine = new GameEngine(WabashRuntime)

// What a replay must reproduce: everything the table shows.
function shown(state: WabashGameState) {
    return {
        machineState: state.machineState,
        activePlayerIds: state.activePlayerIds,
        players: state.players,
        railroads: state.railroads,
        decisions: state.decisions,
        industry: state.industry,
        developed: state.developed,
        shareAuction: state.shareAuction,
        expansion: state.expansion,
        cycles: state.cycles,
        result: state.result,
        winningPlayerIds: state.winningPlayerIds,
        actionCount: state.actionCount
    }
}

// A player's action as it was sent, without its place in the history; the engine works out its
// metadata again.
function asSent(action: GameAction): GameAction {
    const {
        index: _index,
        undoPatch: _undo,
        forwardPatch: _forward,
        createdAt: _created,
        ...sent
    } = action
    return sent
}

// The file writes dates as ISO strings; the engine takes them as dates.
function withDates(action: GameAction): GameAction {
    return action.createdAt === undefined
        ? action
        : { ...action, createdAt: new Date(action.createdAt) }
}

// Takes every action back to the start, then plays the players' actions again from there through
// the engine, which adds the system actions itself.
function replayed({ game, state, actions }: ScenarioFile): WabashGameState {
    let start = structuredClone(state)
    for (const action of actions.toSorted((a, b) => (b.index ?? 0) - (a.index ?? 0))) {
        start = engine.undoProcessedAction({ action: withDates(action), state: start })
    }
    expect(start.actionCount).toBe(0)
    // The start is the one the engine deals for this game and its seed, so nothing was placed by
    // hand before the first action either.
    const { startedAt: _started, ...unstarted } = structuredClone(game)
    const { initialState } = engine.startGame(
        { ...unstarted, status: GameStatus.WaitingToStart },
        { masterSeed: start.masterSeed }
    )
    expect(shown(start)).toEqual(shown(initialState))
    let replay = start
    for (const action of actions.filter((one) => one.source === ActionSource.User)) {
        replay = engine.executeAction({ action: asSent(action), state: replay, game }).updatedState
    }
    return replay
}

function lastDividends(actions: readonly GameAction[]) {
    const last = actions.findLast(isPayGeneralDividends)
    return last?.metadata
}

describe('the scenarios the harness offers', () => {
    it('offers one for each position the table must show', () => {
        expect(scenarios.map(([name]) => name).toSorted()).toEqual(
            [
                'opening-auction',
                'shared-city',
                'chicago-and-the-wabash-auction',
                'general-dividends',
                'expansion',
                'decision-at-end',
                'five-shares-to-offer',
                'five-railroads-to-build',
                'game-end-track-built',
                'game-end-shares-sold',
                'game-end-development-cubes',
                'game-end-detroit-developed'
            ].toSorted()
        )
    })

    it.each(scenarios)(
        '%s is a valid saved game with every action that led to it',
        (_name, file) => {
            const { game, state, actions } = file
            expect(WabashGameStateValidator.Check(state)).toBe(true)
            expect(state.gameId).toBe(game.id)
            expect(actions.every((action) => action.gameId === game.id)).toBe(true)
            expect(actions).toHaveLength(state.actionCount)
            expect(game.players.map((player) => player.name)).toEqual([
                'Dana',
                'Rhys',
                'Ann',
                'Tovah'
            ])
        }
    )

    it.each(scenarios)(
        '%s is a position the engine reaches from the players’ actions',
        (_name, file) => {
            expect(shown(replayed(file))).toEqual(shown(file.state))
        }
    )

    it.each(scenarios)(
        '%s: each Expansion shows the dividend the railroad’s card showed before and after it',
        (_name, { state, actions }) => {
            const game = actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
            // The dividend of every railroad after each count of actions, by taking them back.
            let past = structuredClone(state)
            const dividends = new Map<number, Record<string, number>>()
            const note = (count: number) => {
                const board = new HydratedWabashGameState(structuredClone(past))
                dividends.set(
                    count,
                    Object.fromEntries(
                        board.railroads.map(({ id }) => [id, generalDividendPerShare(board, id)])
                    )
                )
            }
            note(game.length)
            for (const [index, action] of [...game.entries()].toReversed()) {
                past = engine.undoProcessedAction({ action: withDates(action), state: past })
                note(index)
            }
            for (const entry of historyEntries(game)) {
                const turn = entryActions(entry)
                const { railroadId, builds, running, dividend } = expansionSummary(turn, game)
                if (railroadId === undefined || running || builds.length === 0) continue
                const first = game.findIndex((action) => action.id === builds.at(0)?.id)
                const last = game.findIndex((action) => action.id === builds.at(-1)?.id)
                expect(dividend).toEqual({
                    before: dividends.get(first)?.[railroadId],
                    after: dividends.get(last + 1)?.[railroadId]
                })
            }
        }
    )

    it('refuses a position placed by hand', () => {
        const [, file] = scenarios[0] ?? []
        if (!file) throw Error('No scenario')
        const placed = structuredClone(file)
        placed.state.railroads[0]?.track.push('cleveland')
        expect(() => expect(shown(replayed(placed))).toEqual(shown(placed.state))).toThrow()
    })

    it('shows what each scenario is named for', () => {
        const scenario = (name: string) => {
            const file = files[`../../scenarios/${name}.json`]
            if (!file) throw Error(`No scenario ${name}`)
            return file
        }
        expect(scenario('opening-auction').state.shareAuction?.kind).toBe(ShareAuctionKind.Initial)
        const city = scenario('shared-city').state
        expect(
            Math.max(...MAP_HEXES.map((hex) => occupants(city, hex.id).length))
        ).toBeGreaterThanOrEqual(4)
        expect(scenario('chicago-and-the-wabash-auction').state.shareAuction?.kind).toBe(
            ShareAuctionKind.Wabash
        )
        const dividends = scenario('general-dividends')
        expect(dividends.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(lastDividends(dividends.actions)?.detroitStep).toBeDefined()
        const atEnd = scenario('decision-at-end').state
        expect(atEnd.machineState).toBe(MachineState.ChoosingDecision)
        expect(atEnd.decisions[Decision.Capitalization]).toBe(
            DECISION_STEPS_TO_END[Decision.Capitalization]
        )
        const offers = scenario('five-shares-to-offer').state
        expect(offers.machineState).toBe(MachineState.ChoosingDecision)
        expect(offers.decisions[Decision.Capitalization]).not.toBe(
            DECISION_STEPS_TO_END[Decision.Capitalization]
        )
        expect(offerableRailroads(offers)).toEqual([...RAILROAD_IDS])
        const build = scenario('five-railroads-to-build').state
        expect(build.machineState).toBe(MachineState.ChoosingDecision)
        expect(build.decisions[Decision.Expansion]).not.toBe(
            DECISION_STEPS_TO_END[Decision.Expansion]
        )
        expect(build.activePlayerIds).toHaveLength(1)
        const [builder] = build.activePlayerIds
        const held = build.railroads.filter(
            (railroad) => builder !== undefined && (railroad.shares[builder] ?? 0) > 0
        )
        expect(held.map((railroad) => railroad.id)).toEqual([...RAILROAD_IDS])
        const ends: [string, EndCondition][] = [
            ['game-end-track-built', EndCondition.TrackBuilt],
            ['game-end-shares-sold', EndCondition.SharesSold],
            ['game-end-development-cubes', EndCondition.DevelopmentCubes],
            ['game-end-detroit-developed', EndCondition.DetroitDeveloped]
        ]
        for (const [name, condition] of ends) {
            const ended = scenario(name)
            expect(ended.state.result, name).toBeDefined()
            expect(lastDividends(ended.actions)?.endConditions, name).toContain(condition)
        }
    })

    it.each(scenarios.filter(([name]) => name.startsWith('game-end')))(
        '%s: each ticket shows what the recorded last General Dividends paid its player',
        (_name, file) => {
            const payouts = lastDividends(file.actions)?.payouts ?? []
            const state = new HydratedWabashGameState(structuredClone(file.state))
            expect(payouts.length).toBeGreaterThan(0)
            for (const { playerId } of state.players) {
                expect(ticketView(state, playerId).lines).toEqual(
                    payouts
                        .filter((payout) => payout.playerId === playerId)
                        .map(({ railroadId, shares, amount }) => ({ railroadId, shares, amount }))
                )
            }
        }
    )
})
