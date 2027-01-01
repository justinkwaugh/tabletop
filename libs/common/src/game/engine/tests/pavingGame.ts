import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    BaseGameInitializer,
    Color,
    GameEngine,
    GameState,
    HydratableAction,
    HydratableGameState,
    PlanStanding,
    PlanningRole,
    PlayerAction,
    PlayerState,
    PlayerStatus,
    Visibility,
    assert,
    type Game,
    type GameAction,
    type GamePlanning,
    type GameRuntime,
    type MachineContext,
    type PlanningAction,
    type UninitializedGameState
} from '../../../index.js'

// Everybody paves fields at the same time. A field that is reserved belongs to its holder first, so
// others wait for it until the holder is done for the round. What a Player has left for last they pave
// on their way out.
const PavingGameSchema = Type.Object({
    ...GameState.properties,
    machineState: Type.Literal('paving'),
    round: Type.Integer(),
    paved: Type.Record(Type.String(), Type.String()),
    reserved: Type.Record(Type.String(), Type.String()),
    leftForLast: Type.Record(Type.String(), Type.String()),
    done: Type.Array(Type.String()),
    // Those who pave only later in the round.
    late: Type.Array(Type.String()),
    plans: Type.Record(Type.String(), Type.Enum(PlanStanding)),
    planner: Type.Optional(Type.String())
})
export type PavingGameState = Type.Static<typeof PavingGameSchema>
const Validator = Compile(PavingGameSchema)

export function isPavingGameState(state: GameState): state is PavingGameState {
    return Validator.Check(state)
}

export class HydratedPavingGameState
    extends HydratableGameState<typeof PavingGameSchema, PlayerState>
    implements PavingGameState
{
    declare machineState: 'paving'
    declare round: number
    declare paved: Record<string, string>
    declare reserved: Record<string, string>
    declare leftForLast: Record<string, string>
    declare done: string[]
    declare late: string[]
    declare plans: Record<string, PlanStanding>
    declare planner?: string

    constructor(data: PavingGameState) {
        super(data, Validator)
    }

    override isActivePlayer(playerId: string): boolean {
        return super.isActivePlayer(playerId) || this.isWaiting(playerId)
    }

    isWaiting(playerId: string): boolean {
        return this.plans[playerId] === PlanStanding.Waits
    }

    holds(field: string, playerId: string): boolean {
        const holder = this.reserved[field]
        const isOpen = holder === undefined || holder === playerId || this.done.includes(holder)
        return !isOpen && this.planner !== playerId
    }
}

const Pave = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('pave'),
    field: Type.String(),
    // Asks its Player first once more fields are paved than these.
    after: Type.Optional(Type.Integer())
})
type Pave = Type.Static<typeof Pave>
const PaveValidator = Compile(Pave)
class HydratedPave extends HydratableAction<typeof Pave> {
    declare playerId: string
    declare field: string
    constructor(data: Pave) {
        super(data, PaveValidator)
    }
    apply(state: HydratedPavingGameState): void {
        assert(state.paved[this.field] === undefined, 'That field is paved')
        assert(!state.holds(this.field, this.playerId), 'That field is reserved')
        state.paved[this.field] = this.playerId
    }
}

const Done = Type.Object({ ...PlayerAction.properties, type: Type.Literal('done') })
type Done = Type.Static<typeof Done>
const DoneValidator = Compile(Done)
class HydratedDone extends HydratableAction<typeof Done> {
    declare playerId: string
    constructor(data: Done) {
        super(data, DoneValidator)
    }
    apply(state: HydratedPavingGameState): void {
        assert(!state.done.includes(this.playerId), 'That player is done')
        state.done.push(this.playerId)
        state.paved = withLast(state, ({ playerId }) => playerId === this.playerId)
        delete state.plans[this.playerId]
    }
}

const PlanAhead = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('planAhead'),
    goesOn: Type.Optional(Type.Literal(true))
})
type PlanAhead = Type.Static<typeof PlanAhead>
const PlanAheadValidator = Compile(PlanAhead)
class HydratedPlanAhead extends HydratableAction<typeof PlanAhead> {
    declare playerId: string
    constructor(data: PlanAhead) {
        super(data, PlanAheadValidator)
    }
    apply(state: HydratedPavingGameState): void {
        assert(!state.done.includes(this.playerId), 'That player is done')
        state.plans[this.playerId] = PlanStanding.Waits
    }
}

const EndPlan = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('endPlan'),
    failed: Type.Optional(Type.Literal(true))
})
type EndPlan = Type.Static<typeof EndPlan>
const EndPlanValidator = Compile(EndPlan)
class HydratedEndPlan extends HydratableAction<typeof EndPlan> {
    declare playerId: string
    constructor(data: EndPlan) {
        super(data, EndPlanValidator)
    }
    apply(state: HydratedPavingGameState): void {
        assert(state.isWaiting(this.playerId), 'There is no plan to end')
        state.plans[this.playerId] = PlanStanding.CalledBack
    }
}

function withLast(
    { paved, leftForLast, players }: PavingGameState,
    leaves: (player: PlayerState) => boolean
): Record<string, string> {
    const leaving = players.filter(leaves).map(({ playerId }) => playerId)
    const last = Object.entries(leftForLast).filter(
        ([field, playerId]) => leaving.includes(playerId) && paved[field] === undefined
    )
    return { ...paved, ...Object.fromEntries(last) }
}

class PavingPlanning implements GamePlanning<PavingGameState> {
    readonly unordered = ['done']
    canPlan({ type }: GameAction): boolean {
        return type === 'pave' || type === 'done'
    }
    finishes({ type }: GameAction): boolean {
        return type === 'done'
    }
    standing({ plans }: PavingGameState, playerId: string): PlanStanding | undefined {
        return plans[playerId]
    }
    planningState(state: PavingGameState, playerId: string): PavingGameState | undefined {
        if (state.done.includes(playerId)) return undefined
        const plans = { ...state.plans, [playerId]: PlanStanding.CalledBack }
        const paved = withLast(state, (other) => other.playerId !== playerId)
        const planned = { planner: playerId, plans, paved, activePlayerIds: [playerId] }
        return { ...structuredClone(state), ...planned }
    }
    previewState(state: PavingGameState, playerId: string): PavingGameState | undefined {
        if (state.done.includes(playerId)) return undefined
        const paved = withLast(state, (other) => other.playerId !== playerId)
        const isSame = Object.keys(paved).length === Object.keys(state.paved).length
        return isSame ? undefined : { ...structuredClone(state), paved }
    }
    isOvertaken(): boolean {
        return false
    }
    isForLater({ late }: PavingGameState, playerId: string): boolean {
        return late.includes(playerId)
    }
    asksFirst({ paved }: PavingGameState, action: GameAction): boolean {
        if (!PaveValidator.Check(action) || action.after === undefined) return false
        return Object.keys(paved).length > action.after
    }
    planningAction({ round }: PavingGameState, role: PlanningRole): PlanningAction {
        const simultaneousGroupId = groupOf(round)
        switch (role) {
            case PlanningRole.Starts:
                return { type: 'planAhead', simultaneousGroupId }
            case PlanningRole.GoesOn:
                return { type: 'planAhead', simultaneousGroupId, goesOn: true }
            case PlanningRole.Ends:
                return { type: 'endPlan', simultaneousGroupId }
            case PlanningRole.Fails:
                return { type: 'endPlan', simultaneousGroupId, failed: true }
        }
    }
    planningRole(action: GameAction): PlanningRole | undefined {
        if (PlanAheadValidator.Check(action)) {
            return action.goesOn ? PlanningRole.GoesOn : PlanningRole.Starts
        }
        if (EndPlanValidator.Check(action)) {
            return action.failed ? PlanningRole.Fails : PlanningRole.Ends
        }
        return undefined
    }
}

class Initializer extends BaseGameInitializer<PavingGameState, HydratedPavingGameState> {
    initializeGameState(game: Game, state: UninitializedGameState): HydratedPavingGameState {
        const playerIds = game.players.map((player) => player.id)
        return new HydratedPavingGameState({
            ...state,
            activePlayerIds: playerIds,
            machineState: 'paving',
            round: 1,
            paved: {},
            reserved: { a: 'p1', b: 'p1', c: 'p3' },
            leftForLast: {},
            done: [],
            late: [],
            plans: {},
            players: playerIds.map((playerId, index) => ({
                playerId,
                color: [Color.Red, Color.Blue, Color.Green][index]
            })),
            turnManager: {
                series: [],
                turnOrder: playerIds,
                turnCounts: Object.fromEntries(playerIds.map((id) => [id, 0]))
            }
        })
    }
}

type Context = MachineContext<HydratedPavingGameState>

const apiActions = { pave: Pave, done: Done, planAhead: PlanAhead, endPlan: EndPlan }

export const pavingGameRuntime: GameRuntime<PavingGameState, HydratedPavingGameState> = {
    initializer: new Initializer(),
    hydrator: {
        hydrateState: (state) => new HydratedPavingGameState(state),
        hydrateAction: (action) => {
            if (PaveValidator.Check(action)) return new HydratedPave(action)
            if (DoneValidator.Check(action)) return new HydratedDone(action)
            if (PlanAheadValidator.Check(action)) return new HydratedPlanAhead(action)
            if (EndPlanValidator.Check(action)) return new HydratedEndPlan(action)
            throw Error(`Unknown action ${action.type}`)
        }
    },
    canonicalStateValidator: Validator,
    playerColors: [Color.Red, Color.Blue, Color.Green],
    apiActions,
    planning: new PavingPlanning(),
    simultaneousGroupId: ({ round }) => groupOf(round),
    visibility: {
        state: Visibility.createProjector(PavingGameSchema),
        actions: Visibility.createActionProjector(apiActions)
    },
    stateHandlers: {
        paving: {
            enter() {},
            validActionsForPlayer: (playerId: string, { gameState }: Context) =>
                gameState.isActivePlayer(playerId) ? ['pave', 'done', 'planAhead'] : [],
            isValidAction: (action: GameAction, { gameState }: Context) =>
                action.playerId !== undefined && gameState.isActivePlayer(action.playerId),
            onAction(_action: GameAction, { gameState }: Context) {
                const { planner, players } = gameState
                const everybody = players.map(({ playerId }) => playerId)
                if (planner === undefined && gameState.done.length === everybody.length) {
                    gameState.round += 1
                    gameState.done = []
                    gameState.plans = {}
                }
                const { done } = gameState
                const busy = (planner ? [planner] : everybody).filter((id) => !done.includes(id))
                const able = busy.filter((id) => !gameState.isWaiting(id))
                gameState.activePlayerIds = able.length > 0 ? able : busy
                return 'paving'
            }
        }
    }
}

export const pavingGameInfo = {
    id: 'paving-game',
    metadata: {
        name: 'Paving Game',
        description: 'Fixture for planning ahead of others',
        version: '1.0.0',
        designer: 'Tabletop',
        year: '2026',
        minPlayers: 3,
        maxPlayers: 3,
        defaultPlayerCount: 3,
        beta: true
    }
}

export function createPavingGame() {
    const engine = new GameEngine(pavingGameRuntime)
    const game = pavingGameRuntime.initializer.initializeGame(
        {
            id: 'paving-game',
            typeId: 'paving-game',
            ownerId: 'p1',
            seed: 5,
            players: ['p1', 'p2', 'p3'].map((id) => ({
                id,
                name: id,
                userId: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        { info: pavingGameInfo, runtime: pavingGameRuntime }
    )
    const { startedGame, initialState } = engine.startGame(game)
    return { engine, game: startedGame, state: initialState }
}

function groupOf(round: number): string {
    return `round-${round}`
}

type By = { id: string; playerId: string; round?: number }

function action({ id, playerId, round = 1 }: By) {
    return {
        id,
        gameId: 'paving-game',
        source: ActionSource.User as const,
        playerId,
        simultaneousGroupId: groupOf(round)
    }
}

export function pave(field: string, playerId: string, round?: number): Pave {
    return { ...action({ id: `${playerId}-${field}`, playerId, round }), type: 'pave', field }
}

export function done(playerId: string, round?: number): Done {
    return { ...action({ id: `${playerId}-done`, playerId, round }), type: 'done' }
}
