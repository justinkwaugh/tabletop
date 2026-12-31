import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    assertExists,
    AuctionType,
    BaseGameInitializer,
    Color,
    DrawBag,
    GameAction,
    GameState,
    HydratableAction,
    HydratableGameState,
    HydratedTurnManager,
    PlayerAction,
    PlayerState,
    Prng,
    SimultaneousAuction,
    TieResolutionStrategy,
    Visibility,
    type Game,
    type GameRuntime,
    type MachineContext,
    type UninitializedGameState,
    type StartingPositionAssignment
} from '@tabletop/common'

const Token = Type.Object({ id: Type.String() })
const State = Type.Object({
    ...GameState.properties,
    machineState: Type.Literal('playing'),
    board: Type.Array(Type.Number()),
    drawPile: DrawBag(Token),
    drawn: Type.Optional(Token),
    currentAuction: Type.Optional(SimultaneousAuction),
    notes: Type.Optional(Type.Record(Type.String(), Type.String())),
    tallies: Type.Optional(Type.Record(Type.String(), Type.Number()))
})
const CanonicalValidator = Compile(State)
const ProjectedState = Visibility.createProjectionSchema(State)
type ProjectedState = Type.Static<typeof ProjectedState>
const ProjectedValidator = Compile(ProjectedState)

class SyntheticState extends HydratableGameState<typeof ProjectedState, PlayerState> {
    declare machineState: 'playing'
    declare board: number[]
    declare drawPile: ProjectedState['drawPile']
    declare drawn?: ProjectedState['drawn']
    declare currentAuction?: ProjectedState['currentAuction']
    declare notes?: Record<string, string>
    declare tallies?: Record<string, number>

    constructor(state: ProjectedState) {
        super(state, ProjectedValidator)
    }
}

export const Step = Type.Object({ ...PlayerAction.properties, type: Type.Literal('step') })
export type Step = Type.Static<typeof Step>
const StepValidator = Compile(Step)
class StepAction extends HydratableAction<typeof Step> {
    constructor(action: Step) {
        super(action, StepValidator)
    }
    apply(state: SyntheticState) {
        state.board.push(state.getPublicPrng().random(), state.getProtectedPrng().random())
    }
}

const OpenAuction = Type.Object({ ...GameAction.properties, type: Type.Literal('openAuction') })
const OpenAuctionValidator = Compile(OpenAuction)
class OpenAuctionAction extends HydratableAction<typeof OpenAuction> {
    constructor(action: Type.Static<typeof OpenAuction>) {
        super(action, OpenAuctionValidator)
    }
    apply(state: SyntheticState) {
        state.currentAuction = {
            id: state.getPublicPrng().randId(),
            type: AuctionType.Simultaneous,
            participants: state.players.map((player) => ({
                playerId: player.playerId,
                passed: false
            })),
            auctioneerId: state.activePlayerIds[0],
            tie: false,
            tieResolution: TieResolutionStrategy.FirstInOrder
        }
    }
}

export const Draw = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('draw'),
    revealsInfo: Type.Literal(true)
})
export type Draw = Type.Static<typeof Draw>
const DrawValidator = Compile(Draw)
class DrawAction extends HydratableAction<typeof Draw> {
    constructor(action: Draw) {
        super(action, DrawValidator)
    }
    apply(state: SyntheticState, context?: MachineContext) {
        assertExists(context, 'Draw requires a cascade context')
        const token = state.drawPile.items.pop()
        assertExists(token, 'Draw requires a token')
        state.drawn = token
        state.drawPile.remaining--
        context.addSystemAction(OpenAuction, {})
    }
}

export const PlaceBid = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('bid'),
    amount: Visibility.protect(Type.Number(), { policy: Visibility.Policy.Actor })
})
export type PlaceBid = Type.Static<typeof PlaceBid>
const BidValidator = Compile(PlaceBid)
class BidAction extends HydratableAction<typeof PlaceBid> {
    declare playerId: string
    declare amount: number
    constructor(action: PlaceBid) {
        super(action, BidValidator)
    }
    /** A bid of nothing starts the bidding over. */
    apply(state: SyntheticState, context?: MachineContext) {
        const participant = state.currentAuction?.participants.find(
            (player) => player.playerId === this.playerId
        )
        assertExists(participant, 'Bidder must participate in the auction')
        participant.bid = this.amount
        if (this.amount > 0) return
        assertExists(context, 'Starting the bidding over needs a cascade context')
        context.addSystemAction(OpenAuction, {})
    }
}

export const Note = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('note'),
    outOfTurn: Type.Literal(true),
    supersedable: Type.Literal(true),
    text: Type.String()
})
export type Note = Type.Static<typeof Note>
const NoteValidator = Compile(Note)
class NoteAction extends HydratableAction<typeof Note> {
    declare playerId: string
    declare text: string
    constructor(action: Note) {
        super(action, NoteValidator)
    }
    apply(state: SyntheticState, context?: MachineContext) {
        state.notes = { ...state.notes, [this.playerId]: this.text }
        if (
            this.text === 'acts now' ||
            (this.text === 'acts on empty board' && !state.board.length)
        ) {
            assertExists(context, 'A declaration that acts needs its cascade')
            context.addSystemAction(OpenAuction, {})
        }
    }
}

/** A note that tells the machine to step for its Player whenever their turn arrives. */
export const AUTO_STEP = 'auto step'

const StopAutoStep = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('stopAutoStep')
})
const StopAutoStepValidator = Compile(StopAutoStep)
class StopAutoStepAction extends HydratableAction<typeof StopAutoStep> {
    declare playerId: string
    constructor(action: Type.Static<typeof StopAutoStep>) {
        super(action, StopAutoStepValidator)
    }
    apply(state: SyntheticState) {
        state.notes = { ...state.notes, [this.playerId]: 'stopped' }
    }
}

export const Tally = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('tally'),
    outOfTurn: Type.Literal(true),
    sequenced: Type.Literal(true),
    board: Type.Optional(Type.Literal(true))
})
export type Tally = Type.Static<typeof Tally>
const TallyValidator = Compile(Tally)
class TallyAction extends HydratableAction<typeof Tally> {
    declare playerId: string
    declare board?: true
    constructor(action: Tally) {
        super(action, TallyValidator)
    }
    apply(state: SyntheticState) {
        state.tallies = {
            ...state.tallies,
            [this.playerId]: (state.tallies?.[this.playerId] ?? 0) + 1
        }
        if (this.board) state.board.push(-1)
    }
}

class Initializer extends BaseGameInitializer<ProjectedState, SyntheticState> {
    readonly supportsStartingPositions = true
    initializeGameState(
        game: Game,
        state: UninitializedGameState,
        assignment?: StartingPositionAssignment
    ): SyntheticState {
        const colors = [Color.Red, Color.Blue, Color.Green, Color.Yellow]
        const players = game.players.map((player, index) => ({
            playerId: player.id,
            color: colors[index]
        }))
        return new SyntheticState({
            ...state,
            players,
            machineState: 'playing',
            board: [],
            turnManager: HydratedTurnManager.generate(
                players,
                new Prng(state.prng).random,
                assignment
            ),
            drawPile: { items: [{ id: 'hidden-one' }, { id: 'hidden-two' }], remaining: 2 }
        })
    }
}

export const SyntheticRuntime = {
    initializer: new Initializer(),
    canonicalStateValidator: CanonicalValidator,
    hydrator: {
        hydrateState: (state: ProjectedState) => new SyntheticState(state),
        hydrateAction(action: GameAction) {
            if (StepValidator.Check(action)) return new StepAction(action)
            if (DrawValidator.Check(action)) return new DrawAction(action)
            if (OpenAuctionValidator.Check(action)) return new OpenAuctionAction(action)
            if (BidValidator.Check(action)) return new BidAction(action)
            if (NoteValidator.Check(action)) return new NoteAction(action)
            if (TallyValidator.Check(action)) return new TallyAction(action)
            if (StopAutoStepValidator.Check(action)) return new StopAutoStepAction(action)
            throw Error('Unknown synthetic Action')
        }
    },
    playerColors: [Color.Red, Color.Blue, Color.Green],
    apiActions: { step: Step, draw: Draw, bid: PlaceBid, note: Note, tally: Tally },
    stopUndoneDeclaration(instructed: GameAction, context: MachineContext<SyntheticState>) {
        context.addSystemAction(StopAutoStep, { playerId: instructed.playerId })
    },
    stateHandlers: {
        playing: {
            enter(context: MachineContext<SyntheticState>) {
                const state = context.gameState
                const playerId = state.activePlayerIds[0]
                if (playerId && state.notes?.[playerId] === AUTO_STEP)
                    context.addSystemAction(Step, {
                        playerId,
                        instructedBy: `${AUTO_STEP}@${state.actionCount}`
                    })
            },
            validActionsForPlayer() {
                return ['step', 'draw', 'bid', 'note', 'tally']
            },
            isValidAction(action: GameAction, context: MachineContext<SyntheticState>) {
                return (
                    StepValidator.Check(action) ||
                    DrawValidator.Check(action) ||
                    OpenAuctionValidator.Check(action) ||
                    BidValidator.Check(action) ||
                    (NoteValidator.Check(action) &&
                        action.text !== 'invalid' &&
                        (action.text !== 'needs board' || context.gameState.board.length > 0)) ||
                    TallyValidator.Check(action) ||
                    StopAutoStepValidator.Check(action)
                )
            },
            onAction(action: GameAction, context: MachineContext<SyntheticState>) {
                if (action.type === 'step') {
                    const state = context.gameState
                    state.turnManager.endTurn(state.actionCount)
                    state.activePlayerIds = [state.turnManager.startNextTurn(state.actionCount)]
                }
                return 'playing'
            }
        }
    },
    visibility: {
        state: Visibility.createProjector(State),
        actions: Visibility.createActionProjector({
            step: Step,
            draw: Draw,
            openAuction: OpenAuction,
            stopAutoStep: StopAutoStep,
            bid: PlaceBid,
            note: Note,
            tally: Tally
        })
    }
} satisfies GameRuntime<ProjectedState, SyntheticState>

export const SyntheticDefinition = {
    runtime: SyntheticRuntime,
    info: {
        id: 'synthetic',
        metadata: {
            name: 'Synthetic',
            description: 'Backend boundary test fixture',
            version: '1.0.0',
            designer: 'Tabletop',
            year: '2026',
            minPlayers: 3,
            maxPlayers: 3,
            defaultPlayerCount: 3,
            beta: true
        }
    }
}
