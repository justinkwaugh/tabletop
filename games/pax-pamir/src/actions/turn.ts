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
import type { HydratedPaxGameState } from '../model/gameState.js'
import { isTopple } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Capability, asHeadline } from '../components/khyberKnives.js'
import { Mode } from '../components/modes.js'
import { MARKET_COLUMNS } from '../components/setup.js'
import { rulesOf } from '../definition/gameConfig.js'
import { payStandingOrders } from '../model/interrupts.js'
import { MachineState } from '../definition/states.js'
import { newTurn } from '../model/gameState.js'
import { supremacyCheck } from '../model/influence.js'
import { emptyRow, lapsingCards, marketSlots } from '../model/market.js'
import { TaskKind, type Task } from '../model/tasks.js'
import { lapseTopple, resolveTopple } from '../model/topple.js'
import { mustAct } from '../model/turn.js'
import { EffectsMetadata, PlayerAction, affairsOf } from './shared.js'

export type EmpireCount = Type.Static<typeof EmpireCount>
export const EmpireCount = Type.Object({
    empire: Type.Enum(Empire),
    // Units of the regime's mode.
    units: Type.Integer(),
    missing: Type.Array(Type.Enum(Mode))
})

export type ResolveToppleMetadata = Type.Static<typeof ResolveToppleMetadata>
export const ResolveToppleMetadata = Type.Object({
    buyerId: Type.String(),
    regime: Type.Enum(Mode),
    cardId: Type.Integer(),
    // The empire the Topple found supreme; none when it failed.
    empire: Type.Optional(Type.Enum(Empire)),
    // Victory points gained by each player, in Nation Building.
    points: Type.Optional(Type.Record(Type.String(), Type.Integer())),
    counts: Type.Array(EmpireCount),
    effects: EffectsMetadata.properties.effects
})

export type ResolveTopple = Type.Static<typeof ResolveTopple>
export const ResolveTopple = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ResolveTopple),
            metadata: Type.Optional(ResolveToppleMetadata)
        })
    ])
)

const ResolveToppleValidator = Compile(ResolveTopple)

export function isResolveTopple(action?: GameAction): action is ResolveTopple {
    return action?.type === ActionType.ResolveTopple
}

export class HydratedResolveTopple
    extends HydratableAction<typeof ResolveTopple>
    implements ResolveTopple
{
    declare type: ActionType.ResolveTopple
    declare metadata?: ResolveToppleMetadata

    constructor(data: ResolveTopple) {
        super(data, ResolveToppleValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const { topple } = state
        const buyerId = state.turnPlayerId()
        assertExists(topple, 'No Topple has been bought')
        assertExists(buyerId, 'A Topple is bought on a turn')
        const affairs = affairsOf(state, context)
        payStandingOrders(affairs)
        const counts = Object.values(Empire).map((empire) => {
            const { units, missing } = supremacyCheck(state, empire)
            return { empire, units, missing }
        })
        state.topple = undefined
        const { regime } = state
        const resolved = resolveTopple(state, rulesOf(context?.gameConfig), topple, buyerId)
        if (state.finale === undefined) affairs.settle()
        this.metadata = {
            buyerId,
            regime,
            cardId: topple,
            ...resolved,
            counts,
            effects: affairs.effects
        }
    }
}

export type EndTurnMetadata = Type.Static<typeof EndTurnMetadata>
export const EndTurnMetadata = Type.Object({
    lapsed: Type.Array(Type.Integer()),
    effects: EffectsMetadata.properties.effects
})

export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            playerId: Type.String(),
            metadata: Type.Optional(EndTurnMetadata)
        })
    ])
)

const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

// Rule F1: Patriots and Topples still in the free column slip away, leaving their rupees behind.
export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare playerId: string
    declare metadata?: EndTurnMetadata

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assert(
            state.machineState === MachineState.Acting && state.turnPlayerId() === this.playerId,
            'It is not your turn'
        )
        assert(!mustAct(state, this.playerId), 'You have to take two actions')
        state.turn.ended = true
        const lapsed: number[] = []
        const news: Task[] = []
        for (const { row, column, card } of lapsingCards(state.market)) {
            const cards = state.market[row]
            cards[column] = null
            const heir = cards.find((each) => each !== null) ?? marketSlots(state.market)[0]?.card
            if (heir) heir.rupees += card.rupees
            lapsed.push(card.cardId)
            const headline = asHeadline(card.cardId)
            if (isTopple(card.cardId) && news.length > 0) {
                news.push({ kind: TaskKind.Lapse, cardId: card.cardId })
            } else if (isTopple(card.cardId)) {
                lapseTopple(state, rulesOf(context?.gameConfig), card.cardId)
            } else if (headline !== undefined) {
                news.push({ kind: TaskKind.Headline, cardId: headline })
            } else {
                state.discards.push(card.cardId)
            }
        }
        const affairs = affairsOf(state, context)
        if (state.finale === undefined) {
            // The tableau is trimmed once every Headline has run its course.
            state.tasks.push(
                ...news,
                news.length > 0
                    ? { kind: TaskKind.NewsOver, playerId: this.playerId }
                    : { kind: TaskKind.Trim, playerId: this.playerId }
            )
            affairs.settle()
        }
        this.metadata = { lapsed, effects: affairs.effects }
    }
}

export type RefreshMarketMetadata = Type.Static<typeof RefreshMarketMetadata>
export const RefreshMarketMetadata = Type.Object({
    drawn: Type.Array(Type.Integer()),
    effects: Type.Optional(EffectsMetadata.properties.effects)
})

export type RefreshMarket = Type.Static<typeof RefreshMarket>
export const RefreshMarket = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RefreshMarket),
            metadata: Type.Optional(RefreshMarketMetadata)
        })
    ])
)

const RefreshMarketValidator = Compile(RefreshMarket)

export function isRefreshMarket(action?: GameAction): action is RefreshMarket {
    return action?.type === ActionType.RefreshMarket
}

// Rule F3: the market closes up to the left, new cards fill it, and play passes on.
export class HydratedRefreshMarket
    extends HydratableAction<typeof RefreshMarket>
    implements RefreshMarket
{
    declare type: ActionType.RefreshMarket
    declare metadata?: RefreshMarketMetadata

    constructor(data: RefreshMarket) {
        super(data, RefreshMarketValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const drawn: number[] = []
        state.market = state.market.map((row) => {
            const cards = row.filter((card) => card !== null)
            const wanted = Math.min(MARKET_COLUMNS - cards.length, state.deck.count())
            const fresh = Array.from({ length: wanted }, () => state.deck.draw())
            drawn.push(...fresh)
            const filled = [...cards, ...fresh.map((cardId) => ({ cardId, rupees: 0 }))]
            return emptyRow().map((_, column) => filled[column] ?? null)
        })
        if (drawn.length > 0) this.revealsInfo = true
        this.metadata = { drawn }
        state.turnManager.endTurn(state.actionCount)
        state.turnManager.startNextTurn(state.actionCount)
        state.turn = newTurn()
        for (const wazir of state.wazirs ?? []) delete wazir.hostId
        this.claimLineage(state)
        const effects = affairsOf(state, context).settle()
        if (effects.length > 0) this.metadata.effects = effects
    }

    // A pauper of ancient lineage starts the turn by taking two rupees, wherever they are.
    private claimLineage(state: HydratedPaxGameState) {
        const playerId = state.turnPlayerId()
        assertExists(playerId, 'Another turn has started')
        const player = state.getPlayerState(playerId)
        const capability = Capability.ClaimOfAncientLineage
        if (player.rupees > 0 || !player.commands(capability)) return
        const rupee = { kind: TaskKind.Rupee as const, playerId, capability }
        state.tasks.push({ ...rupee }, { ...rupee })
    }
}
