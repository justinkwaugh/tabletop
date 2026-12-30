import {
    ActionSource,
    PlanStanding,
    PlanningRole,
    actionTiming,
    assert,
    assertExists,
    createPlanningAction,
    foreseePlan,
    nextPlanMove,
    planProgress,
    type GameAction,
    type PlanContext,
    type PlanProgress,
    type Prng
} from '@tabletop/common'
import { isEndPlan } from '../actions/planning.js'
import { laidAnyway } from '../actions/wonder.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import { botMove } from './bot.js'
import { engine, type Move, type Table } from './table.js'

// Players who plan whatever they are held up in, and a host that plays their plans for them.
export class Planners {
    // Every type of Action that the host has played out of a plan, in order.
    readonly played: ActionType[] = []
    handedBack = 0
    askedAtWonder = 0
    private readonly plans = new Map<string, readonly GameAction[]>()
    private count = 0

    constructor(
        readonly table: Table,
        private readonly random: Prng
    ) {}

    playUntil(turn: number, most = 6000): this {
        for (let round = 0; round < most; round++) {
            const { state } = this.table
            if (state.turn >= turn || state.machineState === MachineState.EndOfGame) return this
            const everybody = state.players.map(({ playerId }) => playerId)
            const able = everybody.filter((playerId) => this.canPlay(playerId))
            const playerId = able[this.random.randInt(able.length)]
            if (playerId !== undefined) this.visit(playerId)
            const isStuck = playerId === undefined
            for (const each of everybody) {
                if (this.standingOf(each) !== PlanStanding.Waits) continue
                if (isStuck || this.random.randInt(2) === 0) this.goOn(each)
            }
            assert(
                !isStuck || this.table.state.actionCount > state.actionCount,
                `Nobody can go on in turn ${state.turn}`
            )
        }
        throw Error(`The planners never got there: turn ${this.table.state.turn}`)
    }

    private planOf(playerId: string): readonly GameAction[] {
        return this.standingOf(playerId) === undefined ? [] : (this.plans.get(playerId) ?? [])
    }

    private standingOf(playerId: string): PlanStanding | undefined {
        return engine.runtime.planning?.standing(this.table.state, playerId)
    }

    // Whoever has nothing to plan can still be asked something in the game as it is.
    private viewOf(playerId: string): RoadsAndBoatsProjectedState {
        const { state } = this.table
        const plan = this.planOf(playerId)
        const foreseen = foreseePlan(this.contextOf(playerId), plan)
        const view = foreseen?.outcomes.at(-1)?.state ?? foreseen?.start ?? state
        const isPlanning = this.standingOf(playerId) === PlanStanding.Waits || plan.length > 0
        return isPlanning || view.activePlayerIds.includes(playerId) ? view : state
    }

    private canPlay(playerId: string): boolean {
        if (!this.isAble(playerId)) return false
        const goesOn = nextPlanMove(this.contextOf(playerId), this.planOf(playerId)) !== undefined
        return goesOn || this.progressOf(playerId) === 'asks' || this.hasTurn(playerId)
    }

    private isAble(playerId: string): boolean {
        return (
            this.table.state.activePlayerIds.includes(playerId) ||
            this.standingOf(playerId) === PlanStanding.Waits
        )
    }

    private hasTurn(playerId: string): boolean {
        return this.viewOf(playerId).activePlayerIds.includes(playerId)
    }

    private progressOf(playerId: string): PlanProgress['kind'] {
        return planProgress(this.contextOf(playerId), this.planOf(playerId)).kind
    }

    // With their game open a player's plan is played at once, whether they are waiting or not.
    private visit(playerId: string) {
        for (let moves = 1 + this.random.randInt(8); moves > 0; moves--) {
            this.goOn(playerId)
            const progress = this.progressOf(playerId)
            if (progress === 'broken') this.giveWay(playerId)
            if (progress === 'asks') this.layAnyway(playerId)
            if (!this.isAble(playerId) || !this.hasTurn(playerId)) return
            this.take(playerId)
        }
        this.goOn(playerId)
    }

    // Gives up the plan, or only the step in it that no longer works.
    private giveWay(playerId: string) {
        const plan = this.planOf(playerId)
        const progress = planProgress(this.contextOf(playerId), plan)
        const isOnlyThat = progress.kind === 'broken' && this.random.randInt(2) === 0
        this.plans.set(playerId, isOnlyThat ? plan.filter((step) => step !== progress.step) : [])
        this.goOn(playerId)
    }

    private layAnyway(playerId: string) {
        this.askedAtWonder += 1
        this.plans.set(playerId, this.planOf(playerId).map(laidAnyway))
        this.goOn(playerId)
    }

    private take(playerId: string) {
        const view = new HydratedRoadsAndBoatsGameState(structuredClone(this.viewOf(playerId)))
        const move = botMove(view, playerId, this.random)
        const asksFirst = move.type === ActionType.BuyBrick && this.random.randInt(2) === 0
        const group = simultaneousGroupId(view)
        const step = this.stepFor(playerId, {
            ...(group ? { simultaneousGroupId: group } : {}),
            ...(asksFirst ? { bricksBelow: view.wonder.length } : {}),
            ...move
        })
        const timing = actionTiming(this.contextOf(playerId), this.planOf(playerId), step)
        if (timing === 'now') {
            this.table.act(playerId, moveOf(step))
        } else if (timing === 'planned') {
            if (this.standingOf(playerId) === undefined) {
                const start = createPlanningAction(this.contextOf(playerId), PlanningRole.Starts)
                this.table.act(playerId, moveOf(start))
                this.plans.delete(playerId)
            }
            this.add(playerId, step)
        } else if (step.type !== ActionType.Wait && engine.runtime.planning?.canPlan(step)) {
            throw Error(`${step.type} in turn ${this.table.state.turn}: ${timing.invalid}`)
        }
    }

    // What a player does while a step no longer works comes before that one.
    private add(playerId: string, step: GameAction) {
        const plan = this.planOf(playerId)
        const broken = foreseePlan(this.contextOf(playerId), plan)?.broken
        const position = broken ? plan.indexOf(broken) : plan.length
        this.plans.set(playerId, plan.toSpliced(position, 0, step))
    }

    private goOn(playerId: string) {
        for (let moves = 0; ; moves++) {
            const move = nextPlanMove(this.contextOf(playerId), this.planOf(playerId))
            if (move === undefined) return
            assert(moves < 100, 'A plan comes to an end')
            const played = moveOf(move.action)
            if (isEndPlan(move.action)) this.handedBack += 1
            else this.played.push(played.type)
            this.table.act(playerId, played)
            this.plans.set(playerId, move.rest)
        }
    }

    private stepFor(playerId: string, move: Move): GameAction {
        this.count += 1
        return {
            id: `step${this.count}`,
            gameId: this.table.state.gameId,
            source: ActionSource.User,
            playerId,
            ...move
        }
    }

    private contextOf(
        playerId: string
    ): PlanContext<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState> {
        return { engine, game: this.table.game, state: this.table.state, playerId }
    }
}

function moveOf({ type, ...rest }: GameAction): Move {
    const known = Object.values(ActionType).find((candidate) => candidate === type)
    assertExists(known, `Unknown action type ${type}`)
    return { type: known, ...rest }
}
