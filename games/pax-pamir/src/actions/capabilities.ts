import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    remove,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { Capability } from '../components/khyberKnives.js'
import { Region } from '../components/regions.js'
import { Destination } from '../model/affairs.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { spendAction } from '../model/limits.js'
import { paymentsOf, rightmostDue, slotOf } from '../model/market.js'
import { PieceKind, SpyPlace, SpyPost, SpyRemoval } from '../model/pieces.js'
import {
    CONSCRIPTS,
    KOH_I_NOOR_COST,
    OUTREACH_REGIONS,
    RECRUIT_COST,
    hidingCost,
    kohINoorProblem,
    powerProblem,
    releaseProblem,
    terrorRupees
} from '../model/powers.js'
import { costProblem } from '../model/specials.js'
import { TaskKind } from '../model/tasks.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'
import { Taking } from './special.js'

// What the capabilities of Khyber Knives let their owners do.

export type Conscript = Type.Static<typeof Conscript>
export const Conscript = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Conscript),
            playerId: Type.String(),
            region: Type.Enum(Region),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const ConscriptValidator = Compile(Conscript)

export function isConscript(action?: GameAction): action is Conscript {
    return action?.type === ActionType.Conscript
}

// Conscription: one of your tribes becomes two armies of your empire.
export class HydratedConscript extends HydratableAction<typeof Conscript> implements Conscript {
    declare type: ActionType.Conscript
    declare playerId: string
    declare region: Region
    declare metadata?: EffectsMetadata

    constructor(data: Conscript) {
        super(data, ConscriptValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.Conscription))
        const { playerId, region } = this
        assert(state.tribes(region, playerId) > 0, 'You have no tribe there')
        state.addTribes(region, playerId, -1)
        spendAction(state)
        const to = { kind: PieceKind.Army as const, region }
        state.tasks.push(
            ...Array.from({ length: CONSCRIPTS }, () => ({
                kind: TaskKind.PlaceBought as const,
                playerId,
                to
            }))
        )
        this.metadata = { effects: affairsOf(state, context).settle() }
    }
}

export type RecruitTribe = Type.Static<typeof RecruitTribe>
export const RecruitTribe = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.RecruitTribe),
            playerId: Type.String(),
            region: Type.Enum(Region),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const RecruitTribeValidator = Compile(RecruitTribe)

export function isRecruitTribe(action?: GameAction): action is RecruitTribe {
    return action?.type === ActionType.RecruitTribe
}

// Ghilzai Outreach.
export class HydratedRecruitTribe
    extends HydratableAction<typeof RecruitTribe>
    implements RecruitTribe
{
    declare type: ActionType.RecruitTribe
    declare playerId: string
    declare region: Region
    declare payeeId?: number
    declare metadata?: EffectsMetadata

    constructor(data: RecruitTribe) {
        super(data, RecruitTribeValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.GhilzaiOutreach))
        const { playerId, region } = this
        assert(OUTREACH_REGIONS.includes(region), 'The tribe goes to Herat or Kandahar')
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            state.getPlayerState(playerId),
            paymentsOf(rightmostDue(state.market, RECRUIT_COST), this.payeeId)
        )
        spendAction(state)
        const to = { kind: PieceKind.Tribe as const, region }
        state.tasks.push({ kind: TaskKind.PlaceBought, playerId, to })
        this.metadata = { effects: affairs.settle() }
    }
}

export type RecruitSpy = Type.Static<typeof RecruitSpy>
export const RecruitSpy = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.RecruitSpy),
            playerId: Type.String(),
            targetId: Type.Integer(),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const RecruitSpyValidator = Compile(RecruitSpy)

export function isRecruitSpy(action?: GameAction): action is RecruitSpy {
    return action?.type === ActionType.RecruitSpy
}

// Spy Recruiter.
export class HydratedRecruitSpy extends HydratableAction<typeof RecruitSpy> implements RecruitSpy {
    declare type: ActionType.RecruitSpy
    declare playerId: string
    declare targetId: number
    declare payeeId?: number
    declare metadata?: EffectsMetadata

    constructor(data: RecruitSpy) {
        super(data, RecruitSpyValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.SpyRecruiter))
        const { playerId, targetId } = this
        const player = state.getPlayerState(playerId)
        assert(player.tableauCard(targetId) !== undefined, 'That card is not in your tableau')
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            player,
            paymentsOf(rightmostDue(state.market, RECRUIT_COST), this.payeeId)
        )
        spendAction(state)
        const to = { kind: PieceKind.Spy as const, cardId: targetId, post: SpyPost.Card }
        state.tasks.push({ kind: TaskKind.PlaceBought, playerId, to })
        this.metadata = { effects: affairs.settle() }
    }
}

export type HideCardMetadata = Type.Static<typeof HideCardMetadata>
export const HideCardMetadata = Type.Object({
    cost: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type HideCard = Type.Static<typeof HideCard>
export const HideCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.HideCard),
            playerId: Type.String(),
            targetId: Type.Integer(),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(HideCardMetadata)
        })
    ])
)

const HideCardValidator = Compile(HideCard)

export function isHideCard(action?: GameAction): action is HideCard {
    return action?.type === ActionType.HideCard
}

// Hiding: a tableau card goes back to the hand, however full it is.
export class HydratedHideCard extends HydratableAction<typeof HideCard> implements HideCard {
    declare type: ActionType.HideCard
    declare playerId: string
    declare targetId: number
    declare payeeId?: number
    declare metadata?: HideCardMetadata

    constructor(data: HideCard) {
        super(data, HideCardValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.Hiding))
        const player = state.getPlayerState(this.playerId)
        assert(player.tableauCard(this.targetId) !== undefined, 'That card is not in your tableau')
        const cost = hidingCost(state, this.targetId)
        assertNoProblem(costProblem(state, this.playerId, cost))
        const affairs = affairsOf(state, context)
        affairs.payMarket(player, paymentsOf(rightmostDue(state.market, cost), this.payeeId))
        spendAction(state)
        affairs.removeFromTableau(player, this.targetId, Destination.Hand)
        this.metadata = { cost, effects: affairs.settle() }
    }
}

export type Imprison = Type.Static<typeof Imprison>
export const Imprison = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Imprison),
            playerId: Type.String(),
            spy: SpyRemoval,
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const ImprisonValidator = Compile(Imprison)

export function isImprison(action?: GameAction): action is Imprison {
    return action?.type === ActionType.Imprison
}

// Dungeon: a spy on one of your cards becomes your prisoner.
export class HydratedImprison extends HydratableAction<typeof Imprison> implements Imprison {
    declare type: ActionType.Imprison
    declare playerId: string
    declare spy: SpyRemoval
    declare metadata?: EffectsMetadata

    constructor(data: Imprison) {
        super(data, ImprisonValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.Dungeon))
        const { playerId, spy } = this
        const player = state.getPlayerState(playerId)
        assert(spy.playerId !== playerId, 'You imprison the spies of other players')
        assert(player.tableauCard(spy.cardId) !== undefined, 'That card is not in your tableau')
        state.removeSpy(spy.cardId, spy.playerId, spy.post)
        const prisoners = (player.prisoners ??= [])
        prisoners.push(spy.playerId)
        spendAction(state)
        const affairs = affairsOf(state, context)
        affairs.harm(spy.playerId)
        this.metadata = { effects: affairs.settle() }
    }
}

export type FreePrisoner = Type.Static<typeof FreePrisoner>
export const FreePrisoner = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.FreePrisoner),
            playerId: Type.String(),
            prisonerId: Type.String(),
            targetId: Type.Integer(),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const FreePrisonerValidator = Compile(FreePrisoner)

export function isFreePrisoner(action?: GameAction): action is FreePrisoner {
    return action?.type === ActionType.FreePrisoner
}

// A prisoner goes free onto a card of the jailer’s, without an action.
export class HydratedFreePrisoner
    extends HydratableAction<typeof FreePrisoner>
    implements FreePrisoner
{
    declare type: ActionType.FreePrisoner
    declare playerId: string
    declare prisonerId: string
    declare targetId: number
    declare metadata?: EffectsMetadata

    constructor(data: FreePrisoner) {
        super(data, FreePrisonerValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(releaseProblem(state, this.playerId))
        const player = state.getPlayerState(this.playerId)
        const { prisonerId, targetId } = this
        const { prisoners = [] } = player
        assert(prisoners.includes(prisonerId), 'You have no spy of that player')
        const card = player.tableauCard(targetId)
        assertExists(card, 'That card is not in your tableau')
        remove(prisoners, prisonerId)
        card.spies.push({ playerId: prisonerId, post: SpyPost.Card })
        this.metadata = { effects: affairsOf(state, context).settle() }
    }
}

export type Terrorize = Type.Static<typeof Terrorize>
export const Terrorize = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Terrorize),
            playerId: Type.String(),
            spy: SpyPlace,
            takings: Type.Array(Taking),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const TerrorizeValidator = Compile(Terrorize)

export function isTerrorize(action?: GameAction): action is Terrorize {
    return action?.type === ActionType.Terrorize
}

// Terror Tactics: a spy goes home, and two rupees leave the game.
export class HydratedTerrorize extends HydratableAction<typeof Terrorize> implements Terrorize {
    declare type: ActionType.Terrorize
    declare playerId: string
    declare spy: SpyPlace
    declare takings: Taking[]
    declare metadata?: EffectsMetadata

    constructor(data: Terrorize) {
        super(data, TerrorizeValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(powerProblem(state, this.playerId, Capability.TerrorTactics))
        const due = terrorRupees(state, this.playerId)
        const total = this.takings.reduce((sum, { rupees }) => sum + rupees, 0)
        assert(total === due, `Choose ${due} rupees`)
        state.removeSpy(this.spy.cardId, this.playerId, this.spy.post)
        for (const { playerId, cardId, rupees } of this.takings) {
            if (playerId !== undefined) {
                assert(playerId !== this.playerId, 'Choose the rupees of others')
                const victim = state.getPlayerState(playerId)
                assert(victim.rupees >= rupees, 'That player does not have so many rupees')
                victim.rupees -= rupees
            } else {
                assertExists(cardId, 'Say where the rupees come from')
                const slot = slotOf(state.market, cardId)
                assertExists(slot, 'That card is not in the market')
                assert(slot.card.rupees >= rupees, 'That card does not hold so many rupees')
                slot.card.rupees -= rupees
            }
        }
        spendAction(state)
        this.metadata = { effects: affairsOf(state, context).settle() }
    }
}

export type PayKohINoor = Type.Static<typeof PayKohINoor>
export const PayKohINoor = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PayKohINoor),
            playerId: Type.String(),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const PayKohINoorValidator = Compile(PayKohINoor)

export function isPayKohINoor(action?: GameAction): action is PayKohINoor {
    return action?.type === ActionType.PayKohINoor
}

// Koh-i-Noor: two rupees to the market wake it, without an action.
export class HydratedPayKohINoor
    extends HydratableAction<typeof PayKohINoor>
    implements PayKohINoor
{
    declare type: ActionType.PayKohINoor
    declare playerId: string
    declare payeeId?: number
    declare metadata?: EffectsMetadata

    constructor(data: PayKohINoor) {
        super(data, PayKohINoorValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(kohINoorProblem(state, this.playerId))
        const player = state.getPlayerState(this.playerId)
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            player,
            paymentsOf(rightmostDue(state.market, KOH_I_NOOR_COST), this.payeeId)
        )
        affairs.wake(player, Capability.KohINoor)
        this.metadata = { effects: affairs.settle() }
    }
}
