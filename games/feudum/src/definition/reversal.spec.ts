import {
    ActionSource,
    assertExists,
    playerUndoRestriction,
    PlayerUndoRestriction,
    type GameAction
} from '@tabletop/common'
import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { isCollectLandscapes } from '../actions/collectLandscapes.js'
import { HydratedFeudumGameState, type FeudumProjectedState } from '../model/gameState.js'
import { askToStoreSulfur } from '../model/sulfurToStore.js'
import { giveTile, tableInWindow } from '../testing/atWill.js'
import { Battlefield } from '../testing/combat.js'
import { corpusGames } from '../testing/corpusWalk.js'
import { setPawns } from '../testing/guilds.js'
import { giveSeal, setUp, tableImproving } from '../testing/improving.js'
import { giveVessel } from '../testing/move.js'
import {
    asPlayer,
    processedOf,
    sealsNamedIn,
    seedOf,
    tilesNamedIn,
    viewOf,
    writsNamedIn
} from '../testing/protected.js'
import {
    deedOf,
    positionOf,
    reversible,
    ReversibleTable,
    withAnswersSorted
} from '../testing/reversal.js'
import { sealUnder, tableAtStarve } from '../testing/starve.js'
import { giveCardTurn, type Table } from '../testing/table.js'
import type { GameWalk, WalkStep } from '../testing/walk.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const walks: readonly GameWalk[] = corpusGames([
    { seed: seedOf(23), numPlayers: 3 },
    { seed: seedOf(22), numPlayers: 2 }
]).walks

interface Findings {
    readonly redone: Set<string>
    readonly otherPosition: string[]
    readonly otherDeeds: string[]
    readonly hiddenNamed: string[]
    readonly listedForOthers: string[]
    readonly restarted: Set<string>
    readonly restartedElsewhere: string[]
    readonly strayedOnTheWayBack: string[]
    readonly barred: Set<PlayerUndoRestriction>
    readonly barredWrongly: string[]
}

const findings: Findings = {
    redone: new Set(),
    otherPosition: [],
    otherDeeds: [],
    hiddenNamed: [],
    listedForOthers: [],
    restarted: new Set(),
    restartedElsewhere: [],
    strayedOnTheWayBack: [],
    barred: new Set(),
    barredWrongly: []
}

const ended = ({ after }: WalkStep): FeudumProjectedState => after[after.length - 1]

function concealedNames(value: unknown): string[] {
    return [...writsNamedIn(value), ...sealsNamedIn(value), ...tilesNamedIn(value)]
}

/** R-1.4-H2 A tile in a stack may be named, but its landscape is nobody's yet. */
function namesShown(state: FeudumProjectedState, seat: string, tabled: Pick<GameWalk, 'game'>) {
    const view = viewOf(state, asPlayer(seat), tabled)
    return [...writsNamedIn(view), ...sealsNamedIn(view), ...Object.keys(view.tileLandscapes)]
}

function undoAndRedo(table: ReversibleTable, target: GameAction, seat: string, where: string) {
    const positionNow = () =>
        isCollectLandscapes(target)
            ? withAnswersSorted(table.state, target)
            : positionOf(table.state)
    const before = positionNow()
    const seen = namesShown(table.state, seat, table)
    const { undone, redone } = table.undo(target)
    seen.push(...namesShown(table.state, seat, table))
    if (concealedNames(table.listsOf(seat)).some((name) => !seen.includes(name))) {
        findings.hiddenNamed.push(where)
    }
    if (table.game.players.some(({ id }) => id !== seat && table.listsOf(id))) {
        findings.listedForOthers.push(where)
    }
    const again = table.redo(seat)
    if (!Value.Equal(positionNow(), before)) {
        findings.otherPosition.push(where)
    }
    if (redone.length === 0 && !Value.Equal(again.map(deedOf), undone.map(deedOf))) {
        findings.otherDeeds.push(where)
    }
    findings.redone.add(target.type)
}

/** R-3.2 The seat's own Actions of the turn its latest one belongs to, as the turn manager has it. */
function turnSoFar({ state, played }: ReversibleTable, seat: string): readonly GameAction[] {
    const sent = played.filter(
        ({ playerId, source }) => playerId === seat && source === ActionSource.User
    )
    const at = sent.at(-1)?.index ?? -1
    const turn = state.turnManager.series.findLast(
        ({ playerId, start, end }) =>
            playerId === seat && start <= at && (end === undefined || at < end)
    )
    return turn ? sent.filter(({ index }) => index !== undefined && index >= turn.start) : []
}

/** R-X.2 What bars a turn from going back, read off its history: a reveal, or another seat's move. */
function barsTheTurn(since: readonly GameAction[], first: GameAction, seat: string): boolean {
    return since.some(
        ({ revealsInfo, source, playerId, simultaneousGroupId }) =>
            revealsInfo ||
            (source === ActionSource.User &&
                playerId !== seat &&
                (simultaneousGroupId === undefined ||
                    simultaneousGroupId !== first.simultaneousGroupId))
    )
}

function mayRestart(table: ReversibleTable, seat: string, where: string): boolean {
    const turn = turnSoFar(table, seat)
    if (turn.length === 0) {
        return false
    }
    const [first] = turn
    const since = table.played.slice(table.played.indexOf(first))
    const restriction = playerUndoRestriction(since, first, seat)
    if (barsTheTurn(since, first, seat) !== (restriction !== undefined)) {
        findings.barredWrongly.push(where)
    }
    if (restriction) {
        findings.barred.add(restriction)
    }
    return restriction === undefined
}

function restartTurn(
    table: ReversibleTable,
    seat: string,
    positions: ReadonlyMap<number, unknown>,
    where: string
) {
    const turn = turnSoFar(table, seat)
    if (turn.length < 2) {
        return
    }
    const [first] = turn
    table.undo(first)
    assertExists(first.index, 'An Action in the history has an index')
    if (
        table.state.actionCount !== first.index ||
        !Value.Equal(positionOf(table.state), positions.get(first.index)) ||
        table.listsOf(seat)?.redo?.remaining.length !== turn.length
    ) {
        findings.restartedElsewhere.push(where)
    }
    for (const { type } of turn) {
        const [again] = table.redo(seat)
        if (
            again.type !== type ||
            !Value.Equal(positionOf(table.state), positions.get(table.state.actionCount))
        ) {
            findings.strayedOnTheWayBack.push(`${where} ${type}`)
        }
    }
    findings.restarted.add(turn.map(({ type }) => type).join())
}

function scan({ game, initial, steps }: GameWalk): void {
    const played: GameAction[] = []
    const positions = new Map<number, unknown>([[initial.actionCount, positionOf(initial)]])
    for (const step of steps) {
        played.push(...step.processed)
        const state = ended(step)
        positions.set(state.actionCount, positionOf(state))
        const where = `${step.input.type}#${step.processed[0].index ?? '?'} p${game.players.length}`
        for (const { id: seat } of game.players) {
            const table = new ReversibleTable({ game, state, played })
            const target = table.undoTarget(seat)
            if (target) {
                undoAndRedo(table, target, seat, `${where} ${seat}`)
            }
        }
        for (const { id: seat } of game.players) {
            const table = new ReversibleTable({ game, state, played })
            const may = mayRestart(table, seat, `${where} ${seat}`)
            if (may && seat === step.input.playerId) {
                restartTurn(table, seat, positions, where)
            }
        }
    }
}

walks.forEach(scan)

const AlwaysReveal: readonly ActionType[] = [
    ActionType.FinaliseHand,
    ActionType.Explore,
    ActionType.Harvest,
    ActionType.AnswerAttack,
    ActionType.AnswerStarve
]

interface MadeTable {
    readonly table: Table
    readonly seat: string
    readonly move: Record<string, unknown> & { type: ActionType }
}

const MadeTables: Readonly<Record<string, () => MadeTable>> = {
    'R-3.9.1 an improvement with no tile left to take': () => {
        const { table, playerId, region, spaceId } = tableImproving('town')
        setUp(table, (state) => {
            giveSeal(state, playerId)
            state.regionStacks[region] = state.regionStacks[region].toReversed()
        })
        return {
            table,
            seat: playerId,
            move: { type: ActionType.Improve, spaceId, feudumGuild: 'farmer' }
        }
    },
    'R-3.14.2 a seal reclaimed': () => {
        const starve = tableAtStarve()
        sealUnder(starve)
        const { table, defenderId, role } = starve
        table.moveTo((state) => {
            giveCardTurn(state, defenderId)
            return MachineState.PlayingCards
        })
        return {
            table,
            seat: defenderId,
            move: { type: ActionType.ReclaimImmunitySeal, spaceId: Battlefield, role }
        }
    },
    'R-4.3.3 a region tile spent': () => {
        let tileId = ''
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            tileId = giveTile(state, seat)
        })
        return {
            table,
            seat: playerId,
            move: { type: ActionType.SpendRegionTile, tileId, good: 'iron' }
        }
    },
    'R-4.2.2 a vessel placed': () => {
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            setPawns(state, seat, ['knight'])
            giveVessel(state, seat, 'ship')
        })
        return {
            table,
            seat: playerId,
            move: { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 }
        }
    },
    'R-4.10.2 sulfur stored': () => {
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            askToStoreSulfur(state, seat, 1)
        })
        return {
            table,
            seat: playerId,
            move: { type: ActionType.StoreSulfur, toBarrel: 1 }
        }
    }
}

const UserActionTypes = Object.values(ActionType).slice(
    0,
    Object.values(ActionType).indexOf(ActionType.StartRound)
)

describe('Redo after Undo, at every step of whole games', () => {
    it('comes back to the same position, whichever seat takes back its last Action', () => {
        expect(findings.otherPosition).toEqual([])
    })

    it('has every System Action of the cascade again, once each and with the same record', () => {
        expect(findings.otherDeeds).toEqual([])
    })

    it('R-5.1 names no writ, seal or tile its seat has not seen, and lists nothing for another seat', () => {
        expect(findings.hiddenNamed).toEqual([])
        expect(findings.listedForOthers).toEqual([])
    })

    it('R-X.2 is tried for every Action a seat sends, but those that always reveal', () => {
        const tried = new Set(findings.redone)
        for (const [what, made] of Object.entries(MadeTables)) {
            const { table, seat, move } = made()
            const since = table.processed.length
            table.send(seat, move)
            const taken = reversible(table, since)
            const target = taken.undoTarget(seat)
            assertExists(target, `R-X.2 ${what} reveals nothing`)
            const now = positionOf(taken.state)
            taken.undo(target)
            expect(positionOf(taken.state), what).not.toEqual(now)
            taken.redo(seat)
            expect(positionOf(taken.state), what).toEqual(now)
            tried.add(target.type)
        }
        expect(UserActionTypes.filter((type) => !tried.has(type)).toSorted()).toEqual(
            AlwaysReveal.toSorted()
        )
    })

    it.each(AlwaysReveal)('R-X.2 %s reveals each time it is sent', (type) => {
        const sent = walks.flatMap(processedOf).filter((action) => action.type === type)
        expect(sent.length).toBeGreaterThan(0)
        expect(sent.filter(({ revealsInfo }) => !revealsInfo)).toEqual([])
    })
})

/** The first step a walk has like this, with where it stands. */
function stepLike(matches: (step: WalkStep, walk: GameWalk) => boolean) {
    for (const walk of walks) {
        const at = walk.steps.findIndex((step) => matches(step, walk))
        if (at >= 0) {
            return { walk, at, step: walk.steps[at] }
        }
    }
    throw Error('No game walked has such a step')
}

describe('Restart turn', () => {
    it('R-3.2 goes back to the position the turn opened with, and lists each of its Actions', () => {
        expect(findings.restartedElsewhere).toEqual([])
        expect(findings.restarted).toContain('Move,PlaceDisc')
    })

    it('walks forward one Action a press, by the positions of the turn itself', () => {
        expect(findings.strayedOnTheWayBack).toEqual([])
    })

    it('R-X.2 is refused where the turn drew or another seat acted, and only there', () => {
        expect(findings.barredWrongly).toEqual([])
        expect([...findings.barred].toSorted()).toEqual([
            PlayerUndoRestriction.OtherPlayersActions,
            PlayerUndoRestriction.RevealsInformation
        ])
    })

    it('R-3.2, R-4.4-H1 takes a tile, a vessel, a card and its follow-up as one turn', () => {
        const { walk, at, step } = stepLike(
            ({ input, processed }, { steps }) =>
                input.type === ActionType.Move &&
                processed.every(({ revealsInfo }) => !revealsInfo) &&
                steps[steps.findIndex((one) => one.input === input) + 1].input.type ===
                    ActionType.PlaceDisc
        )
        const seat = step.input.playerId
        const state = new HydratedFeudumGameState(structuredClone(step.before))
        const tileId = giveTile(state, seat)
        giveVessel(state, seat, 'submersible')
        const pawn = state.getPlayerState(seat).pawns.find(({ spaceId }) => spaceId)?.n
        const { input: disc } = walk.steps[at + 1]
        const table = new ReversibleTable({
            game: walk.game,
            state: state.dehydrate(),
            played: []
        })
        const opened = positionOf(table.state)
        const positions = [
            { id: 'tile', type: ActionType.SpendRegionTile, playerId: seat, tileId, good: 'iron' },
            {
                id: 'vessel',
                type: ActionType.PlaceVessel,
                playerId: seat,
                vesselType: 'submersible',
                pawn
            },
            step.input,
            disc
        ].map((input) => {
            table.send(input)
            return positionOf(table.state)
        })
        const turn = turnSoFar(table, seat)
        expect(turn.map(({ type }) => type)).toEqual([
            ActionType.SpendRegionTile,
            ActionType.PlaceVessel,
            ActionType.Move,
            ActionType.PlaceDisc
        ])

        table.undo(turn[0])

        expect(positionOf(table.state)).toEqual(opened)
        for (const position of positions) {
            table.redo(seat)
            expect(positionOf(table.state)).toEqual(position)
        }
        expect(table.listsOf(seat)).toBeUndefined()
    })
})

describe('R-X.2 Undo where a round or the game turns over', () => {
    it('a pass that ends the cards goes back until a seat answers what follows', () => {
        const { walk, at, step } = stepLike(({ input, after }, { steps }) => {
            const next = steps[steps.findIndex((one) => one.input === input) + 1]?.input
            return (
                input.type === ActionType.ForfeitCard &&
                after[after.length - 1].machineState === MachineState.Nourishing &&
                next?.type === ActionType.Nourish &&
                next.playerId !== input.playerId
            )
        })
        const played = walk.steps.slice(0, at + 1).flatMap(({ processed }) => [...processed])
        const table = new ReversibleTable({ game: walk.game, state: ended(step), played })
        const [pass] = step.processed
        expect(table.undoTarget(step.input.playerId)).toEqual(pass)
        const { undone } = table.undo(pass)
        expect(undone.length).toBeGreaterThan(1)
        expect(positionOf(table.state)).toEqual(positionOf(step.before))

        const answered = new ReversibleTable({ game: walk.game, state: ended(step), played })
        answered.send(walk.steps[at + 1].input)
        expect(answered.undoTarget(step.input.playerId)).toBeUndefined()
    })

    it('no Undo goes back over the die, nor into a game that is scored', () => {
        for (const { game, steps, final } of walks) {
            const played: GameAction[] = []
            let rolls = 0
            for (const step of steps) {
                played.push(...step.processed)
                if (step.processed.some(({ type }) => type === ActionType.RollProgressDie)) {
                    rolls += 1
                    const table = new ReversibleTable({ game, state: ended(step), played })
                    expect(game.players.map(({ id }) => table.undoTarget(id))).toEqual(
                        game.players.map(() => undefined)
                    )
                }
            }
            expect(rolls).toBeGreaterThan(0)
            const table = new ReversibleTable({ game, state: final, played })
            expect(final.result).toBeDefined()
            expect(game.players.map(({ id }) => table.undoTarget(id))).toEqual(
                game.players.map(() => undefined)
            )
        }
    })
})

/** Undo votes roll back this many Actions of the seats, the first so many to hold these. */
const VotedBack = 25
const RolledBack = [ActionType.Explore, ActionType.RollProgressDie, ActionType.EndRound]

function typesUndone(steps: readonly WalkStep[]): ReadonlySet<string> {
    return new Set(steps.flatMap(({ processed }) => processed.map(({ type }) => type)))
}

describe('an undo vote that rolls several seats back over their draws and a round’s end', () => {
    const rollbacks = walks.map((walk) => {
        const to = walk.steps.findIndex((_, end) =>
            RolledBack.every((type) =>
                typesUndone(walk.steps.slice(end - VotedBack, end)).has(type)
            )
        )
        return { walk, steps: walk.steps.slice(to - VotedBack, to), to }
    })

    function votedBack({ walk, steps, to }: (typeof rollbacks)[number]) {
        const table = new ReversibleTable({
            game: walk.game,
            state: ended(steps[steps.length - 1]),
            played: walk.steps.slice(0, to).flatMap(({ processed }) => [...processed])
        })
        table.undo(steps[0].processed[0], 'undoVote')
        return table
    }

    it('goes back over a draw, the die and a round’s end', () => {
        for (const { steps } of rollbacks) {
            expect(steps).toHaveLength(VotedBack)
            expect([...typesUndone(steps)]).toEqual(expect.arrayContaining(RolledBack))
        }
    })

    it('R-5.1 each seat’s queue holds its own moves alone, as that seat saw them', () => {
        for (const rollback of rollbacks) {
            const { walk, steps } = rollback
            const table = votedBack(rollback)
            for (const { id: seat } of walk.game.players) {
                const queue = table.listsOf(seat)?.replay?.remaining ?? []
                expect(queue.map(({ recorded }) => recorded.id)).toEqual(
                    steps
                        .filter(({ input }) => input.playerId === seat)
                        .map(({ input }) => input.id)
                )
                const seen = steps.flatMap(({ before, after }) =>
                    [before, ...after].flatMap((state) => namesShown(state, seat, walk))
                )
                expect(concealedNames(queue).filter((name) => !seen.includes(name))).toEqual([])
            }
        }
    })

    it('replayed unchanged, comes to the same positions: its draws, its die and its System Actions', () => {
        for (const rollback of rollbacks) {
            const table = votedBack(rollback)
            expect(positionOf(table.state)).toEqual(positionOf(rollback.steps[0].before))
            for (const step of rollback.steps) {
                const again = table.replayNext(step.input.playerId)
                expect(again.map(deedOf)).toEqual(step.processed.map(deedOf))
                expect(positionOf(table.state)).toEqual(positionOf(ended(step)))
            }
            expect(rollback.walk.game.players.map(({ id }) => table.listsOf(id))).toEqual(
                rollback.walk.game.players.map(() => undefined)
            )
        }
    })
})
