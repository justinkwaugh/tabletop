import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { cardDefinition } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Mode, SpecialAction } from '../components/modes.js'
import { Region, connectionsOf } from '../components/regions.js'
import { WAZIRS } from '../components/wazirs.js'
import { spendBadal } from '../model/badal.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { spendSpecial, specialProblem } from '../model/limits.js'
import { paymentsOf, rightmostDue } from '../model/market.js'
import { PieceKind, SpyPost, Unit, samePiece } from '../model/pieces.js'
import { costProblem } from '../model/specials.js'
import { TaskKind } from '../model/tasks.js'
import { CONSOLIDATE_COST_PER_UNIT, REGIME_CHANGE_COST } from '../model/wazirs.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'

// Everywhere a unit bought through a region's Wazir can go.
export function consolidatePlaces(state: HydratedPaxGameState, region: Region): Unit[] {
    const cards = state
        .seatedPlayers()
        .flatMap((player) => player.tableau)
        .filter(({ cardId }) => cardDefinition(cardId).region === region)
    return [
        { kind: PieceKind.Tribe, region },
        { kind: PieceKind.Army, region },
        ...connectionsOf(region).map((connection): Unit => ({ kind: PieceKind.Road, connection })),
        ...cards.map(({ cardId }): Unit => ({
            kind: PieceKind.Spy,
            cardId,
            post: SpyPost.Card
        }))
    ]
}

export type ConsolidateMetadata = Type.Static<typeof ConsolidateMetadata>
export const ConsolidateMetadata = Type.Object({
    empire: Type.Enum(Empire),
    cost: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type Consolidate = Type.Static<typeof Consolidate>
export const Consolidate = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Consolidate),
            playerId: Type.String(),
            cardId: Type.Integer(),
            wazir: Type.Enum(Region),
            badal: Type.Optional(Type.Integer({ minimum: 1 })),
            units: Type.Array(Unit, { minItems: 1 }),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(ConsolidateMetadata)
        })
    ])
)

const ConsolidateValidator = Compile(Consolidate)

export function isConsolidate(action?: GameAction): action is Consolidate {
    return action?.type === ActionType.Consolidate
}

// Rule J4: units of any kind in or beside the Wazir's region, as many as the host has stars.
export class HydratedConsolidate
    extends HydratableAction<typeof Consolidate>
    implements Consolidate
{
    declare type: ActionType.Consolidate
    declare playerId: string
    declare cardId: number
    declare wazir: Region
    declare badal?: number
    declare units: Unit[]
    declare payeeId?: number
    declare metadata?: ConsolidateMetadata

    constructor(data: Consolidate) {
        super(data, ConsolidateValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const { playerId, cardId, wazir, units } = this
        assertNoProblem(specialProblem(state, playerId, cardId, SpecialAction.Consolidate, wazir))
        const rank = spendBadal(state, playerId, cardId, this.badal)
        assert(units.length <= rank, 'That is more units than the card can place')
        const places = consolidatePlaces(state, wazir)
        assert(
            units.every((unit) => places.some((place) => samePiece(place, unit))),
            'Units go to the region of the Wazir'
        )
        const cost = units.length * CONSOLIDATE_COST_PER_UNIT
        assertNoProblem(costProblem(state, playerId, cost))
        const player = state.getPlayerState(playerId)
        const affairs = affairsOf(state, context)
        affairs.payMarket(player, paymentsOf(rightmostDue(state.market, cost), this.payeeId))
        spendSpecial(state, cardId, SpecialAction.Consolidate, wazir)
        state.tasks.push(
            ...units.map((to) => ({ kind: TaskKind.PlaceBought as const, playerId, to }))
        )
        this.metadata = { empire: player.empire(), cost, effects: affairs.settle() }
    }
}

export type ChangeRegimeMetadata = Type.Static<typeof ChangeRegimeMetadata>
export const ChangeRegimeMetadata = Type.Object({
    from: Type.Enum(Mode),
    effects: EffectsMetadata.properties.effects
})

export type ChangeRegime = Type.Static<typeof ChangeRegime>
export const ChangeRegime = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChangeRegime),
            playerId: Type.String(),
            cardId: Type.Integer(),
            wazir: Type.Enum(Region),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(ChangeRegimeMetadata)
        })
    ])
)

const ChangeRegimeValidator = Compile(ChangeRegime)

export function isChangeRegime(action?: GameAction): action is ChangeRegime {
    return action?.type === ActionType.ChangeRegime
}

// Rule J5: the regime becomes the one the Wazir shows.
export class HydratedChangeRegime
    extends HydratableAction<typeof ChangeRegime>
    implements ChangeRegime
{
    declare type: ActionType.ChangeRegime
    declare playerId: string
    declare cardId: number
    declare wazir: Region
    declare payeeId?: number
    declare metadata?: ChangeRegimeMetadata

    constructor(data: ChangeRegime) {
        super(data, ChangeRegimeValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const { playerId, cardId, wazir } = this
        assertNoProblem(specialProblem(state, playerId, cardId, SpecialAction.RegimeChange, wazir))
        const { regime } = WAZIRS[wazir]
        assertExists(regime, 'That Wazir changes no regime')
        assertNoProblem(costProblem(state, playerId, REGIME_CHANGE_COST))
        const affairs = affairsOf(state, context)
        affairs.payMarket(
            state.getPlayerState(playerId),
            paymentsOf(rightmostDue(state.market, REGIME_CHANGE_COST), this.payeeId)
        )
        // Under Political Fragmentation the action is free, whatever regime follows.
        spendSpecial(state, cardId, SpecialAction.RegimeChange, wazir)
        const from = state.regime
        affairs.setRegime(regime)
        this.metadata = { from, effects: affairs.settle() }
    }
}
