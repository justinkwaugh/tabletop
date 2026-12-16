import {
    ActionSource,
    HydratableAction,
    assert,
    assertExists,
    isInstructedAction,
    type GameAction,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import * as Value from 'typebox/value'
import { defineAction, type ActionDefinition } from '../actions/actionDefinition.js'
import { EighteenXXPlayerAction } from '../actions/eighteenXXPlayerAction.js'
import { presides, sharesOwned } from '../finance/finance.js'
import { instructedTurnKey, instructionOfTurn } from '../game/instructionKeys.js'
import type { EighteenXXStateHandler, EveryStateActions } from '../game/eighteenXXTitleRules.js'
import {
    DeclineOffer,
    PassOnCompany,
    isEndAcquisitionRound,
    type AcquisitionRounds
} from './acquisitionRound.js'
import { PassConversion, PassConvertedShares, type ConversionRounds } from './conversionRound.js'
import {
    MergerAutopassDecision,
    MergerAutopassStopReason,
    activeAcquisitionRound,
    activeConversionRound,
    type HydratedSizedCompanyState,
    type MergerAutopass,
    type SizedCompanyRecords
} from './sizedCompanyState.js'

type AutopassState = Pick<SizedCompanyRecords, 'mergerAutopasses'>
type DeclaringState = HydratedGameState &
    AutopassState &
    Pick<HydratedSizedCompanyState, 'companies' | 'certificates'>

export const SetMergerAutopass = Type.Object(
    {
        ...EighteenXXPlayerAction.properties,
        type: Type.Literal('SetMergerAutopass'),
        outOfTurn: Type.Literal(true),
        supersedable: Type.Literal(true),
        /** Whether the player passes from now on; false cancels a standing autopass. */
        passing: Type.Boolean(),
        /**
         * The decisions to pass, replacing those declared before. Absent while passing, it
         * passes every decision, as autopasses did before players chose them.
         */
        decisions: Type.Optional(Type.Array(MergerAutopassDecision))
    },
    { additionalProperties: false }
)
export type SetMergerAutopass = Type.Static<typeof SetMergerAutopass>
const SetValidator = Compile(SetMergerAutopass)
export function isSetMergerAutopass(action: GameAction): action is SetMergerAutopass {
    return (
        action instanceof HydratedSetMergerAutopass ||
        (action.type === 'SetMergerAutopass' && SetValidator.Check(action))
    )
}

export const StopMergerAutopass = Type.Object(
    {
        ...EighteenXXPlayerAction.properties,
        type: Type.Literal('StopMergerAutopass'),
        reason: MergerAutopassStopReason
    },
    { additionalProperties: false }
)
export type StopMergerAutopass = Type.Static<typeof StopMergerAutopass>
const StopValidator = Compile(StopMergerAutopass)
export function isStopMergerAutopass(action: GameAction): action is StopMergerAutopass {
    return (
        action instanceof HydratedStopMergerAutopass ||
        (action.type === 'StopMergerAutopass' && StopValidator.Check(action))
    )
}

/** Declarations and stops: bookkeeping that history does not show. */
export function isMergerAutopassAction(action: GameAction): boolean {
    return isSetMergerAutopass(action) || isStopMergerAutopass(action)
}

/** A pass a merger autopass made for its player. */
export function isMergerAutopassPass(action: GameAction): boolean {
    const key = action.instructedBy
    return isInstructedAction(action) && !!key && instructionOfTurn(key)?.kind === 'merger'
}

export function declaredMergerAutopassFor(
    state: AutopassState,
    playerId: string
): MergerAutopass | undefined {
    return state.mergerAutopasses?.find((declared) => declared.playerId === playerId)
}

export function mergerAutopassCompanyIds(
    state: Pick<HydratedSizedCompanyState, 'companies' | 'certificates'>,
    playerId: string
): string[] {
    return state.companies
        .filter(
            (company) =>
                company.kind !== 'private' &&
                !company.closed &&
                presides(state, company.id, { kind: 'player', playerId })
        )
        .map((company) => company.id)
}

export function mergerAutopassPasses(
    state: AutopassState,
    playerId: string,
    decision: MergerAutopassDecision
): boolean {
    const declared = declaredMergerAutopassFor(state, playerId)
    if (!declared) return false
    if (!declared.decisions) return !declared.stopReason
    return declared.decisions.some((chosen) => Value.Equal(chosen, decision))
}

export function toggledMergerAutopassDecisions(
    chosen: readonly MergerAutopassDecision[],
    decision: MergerAutopassDecision
): MergerAutopassDecision[] {
    const without = chosen.filter((member) => !Value.Equal(member, decision))
    return without.length < chosen.length ? without : [...chosen, decision]
}

export function mergerAutopassDecisionOf(action: GameAction): MergerAutopassDecision | undefined {
    const companyId = 'companyId' in action ? action.companyId : undefined
    return typeof companyId === 'string' ? passedDecision(action.type, companyId) : undefined
}

function passedDecision(type: string, companyId: string): MergerAutopassDecision | undefined {
    switch (type) {
        case 'PassMerger':
            return { kind: 'merger', companyId }
        case 'PassConvertedShares':
            return { kind: 'trades' }
        case 'DeclineOffer':
            return { kind: 'sale', companyId }
        case 'PassOnCompany':
            return { kind: 'bids' }
        default:
            return undefined
    }
}

/**
 * Whether the decision whose threat stopped the player's autopass still waits on them: turning it
 * back on would stop it again at once.
 */
export function threatenedDecisionWaits(
    state: Pick<SizedCompanyRecords, 'mergerRound'> & { machineState: string },
    playerId: string,
    reason: MergerAutopassStopReason
): boolean {
    if (reason.code !== 'presidency-threatened') return false
    const conversion = activeConversionRound(state)?.conversion
    return (
        state.machineState === 'TradingConvertedShares' &&
        conversion?.companyId === reason.companyId &&
        conversion.traderIds[0] === playerId
    )
}

export function mergerAutopassProblem(
    state: DeclaringState,
    request: Pick<SetMergerAutopass, 'playerId' | 'passing' | 'decisions' | 'supersedesActionId'>
): string | undefined {
    if (state.result) return 'The game has ended'
    if (!state.players.some((player) => player.playerId === request.playerId))
        return 'Only a seated player can autopass'
    // A cancel that names the declaration it replaces withdraws it: replaying without that
    // declaration leaves nothing to cancel.
    if (!request.passing) {
        if (request.decisions) return 'A cancel passes no decisions'
        return request.supersedesActionId !== undefined ||
            declaredMergerAutopassFor(state, request.playerId)
            ? undefined
            : 'There is no autopass to cancel'
    }
    const { decisions } = request
    if (!decisions) return undefined
    if (!decisions.length) return 'Choose a decision to pass'
    if (
        decisions.some(
            (decision, index) =>
                decisions.findIndex((other) => Value.Equal(other, decision)) !== index
        )
    )
        return 'A decision is chosen twice'
    const companyIds = mergerAutopassCompanyIds(state, request.playerId)
    if (
        decisions.some(
            (decision) => 'companyId' in decision && !companyIds.includes(decision.companyId)
        )
    )
        return 'A player passes only the decisions of companies they preside'
    return undefined
}

export class HydratedSetMergerAutopass
    extends HydratableAction<typeof SetMergerAutopass>
    implements SetMergerAutopass
{
    declare type: 'SetMergerAutopass'
    declare playerId: string
    declare outOfTurn: true
    declare supersedable: true
    declare passing: boolean
    declare decisions?: MergerAutopassDecision[]
    constructor(data: SetMergerAutopass) {
        super(data instanceof HydratedSetMergerAutopass ? data.dehydrate() : data, SetValidator)
    }
    apply(state: DeclaringState): void {
        assert(this.source === ActionSource.User, 'An autopass is a player decision')
        const problem = mergerAutopassProblem(state, this)
        assert(!problem, problem)
        const others = (state.mergerAutopasses ?? []).filter(
            (declared) => declared.playerId !== this.playerId
        )
        const declared: MergerAutopass = { playerId: this.playerId }
        if (this.decisions) declared.decisions = structuredClone(this.decisions)
        const autopasses = this.passing ? [...others, declared] : others
        if (autopasses.length) state.mergerAutopasses = autopasses
        else delete state.mergerAutopasses
    }
}

export class HydratedStopMergerAutopass
    extends HydratableAction<typeof StopMergerAutopass>
    implements StopMergerAutopass
{
    declare type: 'StopMergerAutopass'
    declare playerId: string
    declare reason: MergerAutopassStopReason
    constructor(data: StopMergerAutopass) {
        super(data instanceof HydratedStopMergerAutopass ? data.dehydrate() : data, StopValidator)
    }
    apply(state: HydratedGameState & AutopassState): void {
        assert(this.source === ActionSource.System, 'An autopass stops automatically')
        const declared = declaredMergerAutopassFor(state, this.playerId)
        assertExists(declared, 'There is no autopass to stop')
        const stopped = mergerAutopassStoppedDecision(this.reason)
        if (declared.decisions) {
            assert(
                stopped && mergerAutopassPasses(state, this.playerId, stopped),
                'The autopass does not pass that decision'
            )
            declared.decisions = declared.decisions.filter(
                (decision) => !Value.Equal(decision, stopped)
            )
        } else assert(!declared.stopReason, 'The autopass has stopped')
        declared.stopReason = this.reason
    }
}

/** The decision a stop handed back; none for an Undo stop recorded before players chose. */
export function mergerAutopassStoppedDecision(
    reason: MergerAutopassStopReason
): MergerAutopassDecision | undefined {
    return reason.code === 'presidency-threatened' ? { kind: 'trades' } : reason.decision
}

type PassFields = { playerId: string; companyId: string; instructedBy: string }

/** The pass an autopass takes in one of the merger and acquisition rounds' states. */
type AutopassPass<S extends HydratedSizedCompanyState> = {
    type: 'PassMerger' | 'PassConvertedShares' | 'DeclineOffer' | 'PassOnCompany'
    /** The company the decision is about, while there is one. */
    companyId(state: S): string | undefined
    add(context: MachineContext<S>, fields: PassFields): void
}

type Outcome<S extends HydratedSizedCompanyState> =
    | {
          kind: 'pass'
          playerId: string
          pass: AutopassPass<S>
          companyId: string
          decision: MergerAutopassDecision
      }
    | { kind: 'stop'; playerId: string; reason: MergerAutopassStopReason }

/**
 * A player's standing choice of merger and acquisition round decisions to pass: chosen companies
 * neither convert nor merge, or never go up for sale; the player trades no converted shares, or
 * bids in no acquisition auction. It ends with the acquisition round in progress or, declared
 * outside one, the next. It stops passing trades when passing could cost them a presidency, and
 * stops passing a decision whose pass they undo.
 */
export class MergerAutopasses<S extends HydratedSizedCompanyState = HydratedSizedCompanyState> {
    constructor(
        private readonly conversions: ConversionRounds<S>,
        private readonly acquisitions: AcquisitionRounds<S>
    ) {}

    actions(): ActionDefinition[] {
        return [
            defineAction(
                SetMergerAutopass,
                isSetMergerAutopass,
                (action) => new HydratedSetMergerAutopass(action)
            ),
            defineAction(
                StopMergerAutopass,
                isStopMergerAutopass,
                (action) => new HydratedStopMergerAutopass(action)
            )
        ]
    }

    /** A player may declare or cancel their autopass in any state, on their turn or not. */
    readonly everyState: EveryStateActions<S> = {
        owns: (action) => isSetMergerAutopass(action),
        isValid: (action, state) =>
            isSetMergerAutopass(action) &&
            action.source === ActionSource.User &&
            mergerAutopassProblem(state, action) === undefined,
        types: (state, playerId) =>
            mergerAutopassProblem(state, { playerId, passing: true }) === undefined
                ? ['SetMergerAutopass']
                : [],
        next: (_action, _state, machineState) => machineState,
        declarations: {
            is: isSetMergerAutopass,
            clear: (state) => delete state.mergerAutopasses
        }
    }

    /** The rounds' handlers, each passing for a player whose autopass stands. */
    passingIn(
        handlers: Record<string, EighteenXXStateHandler<S>>
    ): Record<string, EighteenXXStateHandler<S>> {
        const passes: Record<string, AutopassPass<S>> = {
            MergerRound: {
                type: 'PassMerger',
                companyId: (state) => this.conversions.companyId(state),
                add: (context, fields) => context.addSystemAction(PassConversion, fields)
            },
            TradingConvertedShares: {
                type: 'PassConvertedShares',
                companyId: (state) => activeConversionRound(state)?.conversion?.companyId,
                add: (context, fields) => context.addSystemAction(PassConvertedShares, fields)
            },
            AcquisitionRound: {
                type: 'DeclineOffer',
                companyId: (state) => this.acquisitions.companyId(state),
                add: (context, fields) => context.addSystemAction(DeclineOffer, fields)
            },
            AcquisitionBidding: {
                type: 'PassOnCompany',
                companyId: (state) => activeAcquisitionRound(state)?.sale?.companyId,
                add: (context, fields) => context.addSystemAction(PassOnCompany, fields)
            }
        }
        return Object.fromEntries(
            Object.entries(handlers).map(([machineState, handler]) => {
                const pass = passes[machineState]
                return [machineState, pass ? this.passing(handler, pass) : handler]
            })
        )
    }

    /** Whether passing on a converted company's shares lets a later trader take its presidency. */
    private threatenedPresidency(state: S, playerId: string): MergerAutopassStopReason | undefined {
        const conversion = activeConversionRound(state)?.conversion
        if (!conversion) return undefined
        const { companyId, traderIds } = conversion
        const { conversions } = this.conversions.rules
        if (conversions.presidentId(state, companyId) !== playerId) return undefined
        if (!conversions.treasuryShareIds(state, companyId).length) return undefined
        const held = (holderId: string) =>
            sharesOwned(state, companyId, { kind: 'player', playerId: holderId })
        const president = held(playerId)
        const rival = traderIds
            .filter((traderId) => traderId !== playerId)
            .find((traderId) => held(traderId) + 1 > president)
        return rival ? { code: 'presidency-threatened', companyId, playerId: rival } : undefined
    }

    private evaluate(
        handler: EighteenXXStateHandler<S>,
        pass: AutopassPass<S>,
        context: MachineContext<S>
    ): Outcome<S> | undefined {
        const state = context.gameState
        const [playerId] = state.activePlayerIds
        if (!playerId || state.activePlayerIds.length !== 1) return undefined
        const companyId = pass.companyId(state)
        if (!companyId) return undefined
        const decision = passedDecision(pass.type, companyId)
        assertExists(decision, `Unknown autopass pass ${pass.type}`)
        if (!mergerAutopassPasses(state, playerId, decision)) return undefined
        if (!handler.validActionsForPlayer(playerId, context).includes(pass.type)) return undefined
        const reason =
            pass.type === 'PassConvertedShares'
                ? this.threatenedPresidency(state, playerId)
                : undefined
        return reason
            ? { kind: 'stop', playerId, reason }
            : { kind: 'pass', playerId, pass, companyId, decision }
    }

    private passing(
        handler: EighteenXXStateHandler<S>,
        pass: AutopassPass<S>
    ): EighteenXXStateHandler<S> {
        const evaluate = (context: MachineContext<S>) => this.evaluate(handler, pass, context)
        const { matches, stopsUndoneTurn } = MergerAutopasses
        return {
            isValidAction(action: HydratedAction, context: MachineContext<S>): boolean {
                if (action.source === ActionSource.System) {
                    const outcome = evaluate(context)
                    if (outcome && (matches(action, outcome) || stopsUndoneTurn(action, outcome)))
                        return true
                    if (isStopMergerAutopass(action)) return false
                }
                return handler.isValidAction(action, context)
            },
            validActionsForPlayer: (playerId: string, context: MachineContext<S>): string[] =>
                handler.validActionsForPlayer(playerId, context),
            enter(context: MachineContext<S>): void {
                handler.enter(context)
                if (context.getPendingActions().length > 0) return
                const outcome = evaluate(context)
                if (!outcome) return
                const { playerId } = outcome
                if (outcome.kind === 'stop') {
                    context.addSystemAction(StopMergerAutopass, {
                        playerId,
                        reason: outcome.reason
                    })
                    return
                }
                outcome.pass.add(context, {
                    playerId,
                    companyId: outcome.companyId,
                    instructedBy: instructedTurnKey({ kind: 'merger' }, context.gameState)
                })
            },
            onAction(action: HydratedAction, context: MachineContext<S>): string {
                const state = context.gameState
                if (isStopMergerAutopass(action)) return state.machineState
                const next = handler.onAction(action, context)
                if (isEndAcquisitionRound(action)) delete state.mergerAutopasses
                return next
            }
        }
    }

    private static matches<S extends HydratedSizedCompanyState>(
        action: HydratedAction,
        outcome: Outcome<S>
    ): boolean {
        if (action.playerId !== outcome.playerId) return false
        if (outcome.kind === 'stop')
            return isStopMergerAutopass(action) && Value.Equal(action.reason, outcome.reason)
        return (
            isInstructedAction(action) &&
            action.type === outcome.pass.type &&
            'companyId' in action &&
            action.companyId === outcome.companyId
        )
    }

    /** Undo took back a pass the autopass made here; the stop it records hands the turn back. */
    private static stopsUndoneTurn<S extends HydratedSizedCompanyState>(
        action: HydratedAction,
        outcome: Outcome<S>
    ): boolean {
        if (
            !isStopMergerAutopass(action) ||
            action.reason.code !== 'undone' ||
            action.playerId !== outcome.playerId ||
            outcome.kind !== 'pass'
        )
            return false
        const { decision } = action.reason
        return decision === undefined || Value.Equal(decision, outcome.decision)
    }
}
