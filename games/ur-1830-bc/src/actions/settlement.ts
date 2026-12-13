import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { KingdomId } from '../components/kingdoms.js'
import { LAND_HEX_IDS, Terrain, landType, type HexId } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { lookAgain } from '../model/autopass.js'
import { forcedSaleBlock, turnKingdomId } from '../model/development.js'
import { NationStatus, type HydratedUrGameState } from '../model/gameState.js'
import { buyBlock, recordSales, saleBlock, sellLand, takeLand } from '../model/land.js'
import { endSettlement, endSettlementTurn, settlementOf } from '../model/rounds.js'
import { dissolveNation } from '../model/technology.js'
import { HydratedDissolveBarahshum } from './development.js'

const PlayerAction = Type.Omit(GameAction, ['playerId'])

function settlementTurnPlayerId(state: HydratedUrGameState): string | undefined {
    if (state.machineState !== MachineState.Settlement) return undefined
    return state.turnManager.currentTurn()?.playerId
}

// A settlement turn that has bought or sold, and has nothing left the player could do in it,
// ends with the action that spent it, so nobody has to press End turn on an empty turn.
function endTurnIfSpent(state: HydratedUrGameState, playerId: string): boolean {
    const more =
        HydratedBuyLand.canBuy(state, playerId) ||
        HydratedUseDer.canUse(state, playerId) ||
        HydratedSellLand.canSell(state, playerId) ||
        HydratedDissolveBarahshum.canDissolve(state, playerId)
    if (more) return false
    endSettlementTurn(state, { passed: false })
    return true
}

const Sale = Type.Object({ hexId: Type.String(), price: Type.Integer({ minimum: 0 }) })

export type BuyLandMetadata = Type.Static<typeof BuyLandMetadata>
export const BuyLandMetadata = Type.Object({
    price: Type.Integer({ minimum: 0 }),
    toKingdom: Type.Boolean(),
    previousOwnerId: Type.Optional(Type.String()),
    monarchs: Type.Array(
        Type.Object({ kingdomId: Type.Enum(KingdomId), monarchId: Type.Optional(Type.String()) })
    ),
    endedTurn: Type.Optional(Type.Boolean())
})

function monarchs(state: HydratedUrGameState) {
    return state.kingdoms.map((kingdom) => ({
        kingdomId: kingdom.id,
        ...(kingdom.monarchId !== undefined ? { monarchId: kingdom.monarchId } : {})
    }))
}

export type BuyLand = Type.Static<typeof BuyLand>
export const BuyLand = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuyLand),
            playerId: Type.String(),
            hexId: Type.String(),
            metadata: Type.Optional(BuyLandMetadata)
        })
    ])
)

export const BuyLandValidator = Compile(BuyLand)

export function isBuyLand(action?: GameAction): action is BuyLand {
    return action?.type === ActionType.BuyLand
}

export class HydratedBuyLand extends HydratableAction<typeof BuyLand> implements BuyLand {
    declare type: ActionType.BuyLand
    declare playerId: string
    declare hexId: HexId
    declare metadata?: BuyLandMetadata

    constructor(data: BuyLand) {
        super(data, BuyLandValidator)
    }

    // Buying land: one area a turn.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
        const settlement = settlementOf(state)
        assert(!settlement.turn.bought, 'Only one area may be bought a turn')
        const block = buyBlock(state, this.playerId, this.hexId)
        assert(block === undefined, `That land cannot be bought: ${block}`)
        const purchase = takeLand(state, this.playerId, this.hexId, { free: false })
        settlement.turn = { bought: true, acted: true }
        this.metadata = { ...purchase, monarchs: monarchs(state) }
        if (endTurnIfSpent(state, this.playerId)) this.metadata.endedTurn = true
    }

    static canBuy(state: HydratedUrGameState, playerId: string): boolean {
        return (
            settlementTurnPlayerId(state) === playerId &&
            !settlementOf(state).turn.bought &&
            LAND_HEX_IDS.some((hexId) => buyBlock(state, playerId, hexId) === undefined)
        )
    }
}

export type SellLandMetadata = Type.Static<typeof SellLandMetadata>
export const SellLandMetadata = Type.Object({
    sales: Type.Array(Sale),
    price: Type.Object({ from: Type.Integer(), to: Type.Integer() }),
    monarchs: BuyLandMetadata.properties.monarchs,
    endedTurn: Type.Optional(Type.Boolean())
})

export type SellLand = Type.Static<typeof SellLand>
export const SellLand = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SellLand),
            playerId: Type.String(),
            hexIds: Type.Array(Type.String(), { minItems: 1 }),
            metadata: Type.Optional(SellLandMetadata)
        })
    ])
)

export const SellLandValidator = Compile(SellLand)

export function isSellLand(action?: GameAction): action is SellLand {
    return action?.type === ActionType.SellLand
}

export class HydratedSellLand extends HydratableAction<typeof SellLand> implements SellLand {
    declare type: ActionType.SellLand
    declare playerId: string
    declare hexIds: HexId[]
    declare metadata?: SellLandMetadata

    constructor(data: SellLand) {
        super(data, SellLandValidator)
    }

    // Selling land: one selling action sells areas of one type. In a state's turn, only its
    // monarch sells, to pay for the maintenance crew.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const settling = state.machineState !== MachineState.StateTurn
        if (!settling) {
            const kingdomId = turnKingdomId(state)
            assert(state.kingdom(kingdomId).monarchId === this.playerId, 'Only the monarch sells')
            const block = forcedSaleBlock(state, kingdomId, this.hexIds)
            assert(block === undefined, `That land cannot be sold: ${block}`)
        } else {
            assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
            const block = saleBlock(state, this.playerId, this.hexIds)
            assert(block === undefined, `That land cannot be sold: ${block}`)
            recordSales(state, this.playerId, this.hexIds)
            const settlement = settlementOf(state)
            settlement.turn.acted = true
            settlement.saleCount = (settlement.saleCount ?? 0) + 1
        }
        const type = landType(this.hexIds[0])
        const from = state.prices[type]
        const sales = sellLand(state, this.playerId, this.hexIds)
        this.metadata = {
            sales,
            price: { from, to: state.prices[type] },
            monarchs: monarchs(state)
        }
        if (settling && endTurnIfSpent(state, this.playerId)) this.metadata.endedTurn = true
    }

    static canSell(state: HydratedUrGameState, playerId: string): boolean {
        return (
            settlementTurnPlayerId(state) === playerId &&
            LAND_HEX_IDS.some((hexId) => saleBlock(state, playerId, [hexId]) === undefined)
        )
    }
}

export type UseDer = Type.Static<typeof UseDer>
export const UseDer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.UseDer),
            playerId: Type.String(),
            hexId: Type.String(),
            metadata: Type.Optional(BuyLandMetadata)
        })
    ])
)

export const UseDerValidator = Compile(UseDer)

export function isUseDer(action?: GameAction): action is UseDer {
    return action?.type === ActionType.UseDer
}

function ownsIndependent(state: HydratedUrGameState, playerId: string, nationId: NationId) {
    const nation = state.nation(nationId)
    return nation.status === NationStatus.Independent && nation.ownerPlayerId === playerId
}

export class HydratedUseDer extends HydratableAction<typeof UseDer> implements UseDer {
    declare type: ActionType.UseDer
    declare playerId: string
    declare hexId: HexId
    declare metadata?: BuyLandMetadata

    constructor(data: UseDer) {
        super(data, UseDerValidator)
    }

    // Der: its owner dissolves it to take any available forest for free, as the turn's buy;
    // earlier sales do not stand in the way (ruling).
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(ownsIndependent(state, this.playerId, NationId.Der), 'You do not own Der')
        const settlement = settlementOf(state)
        assert(!settlement.turn.bought, 'Only one area may be bought a turn')
        assert(landType(this.hexId) === Terrain.Forest, 'Der gives forest')
        dissolveNation(state, NationId.Der)
        const block = buyBlock(state, this.playerId, this.hexId, { free: true })
        assert(block === undefined, `That land cannot be taken: ${block}`)
        const purchase = takeLand(state, this.playerId, this.hexId, { free: true })
        settlement.turn = { bought: true, acted: true }
        this.metadata = { ...purchase, monarchs: monarchs(state) }
        if (endTurnIfSpent(state, this.playerId)) this.metadata.endedTurn = true
    }

    static canUse(state: HydratedUrGameState, playerId: string): boolean {
        return (
            settlementTurnPlayerId(state) === playerId &&
            ownsIndependent(state, playerId, NationId.Der) &&
            !settlementOf(state).turn.bought
        )
    }
}

export type BidPrimogenitureMetadata = Type.Static<typeof BidPrimogenitureMetadata>
export const BidPrimogenitureMetadata = Type.Object({
    refund: Type.Optional(
        Type.Object({ playerId: Type.String(), amount: Type.Integer({ minimum: 0 }) })
    )
})

export type BidPrimogeniture = Type.Static<typeof BidPrimogeniture>
export const BidPrimogeniture = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BidPrimogeniture),
            playerId: Type.String(),
            amount: Type.Integer({ minimum: 1 }),
            metadata: Type.Optional(BidPrimogenitureMetadata)
        })
    ])
)

export const BidPrimogenitureValidator = Compile(BidPrimogeniture)

export function isBidPrimogeniture(action?: GameAction): action is BidPrimogeniture {
    return action?.type === ActionType.BidPrimogeniture
}

export function minimumPrimogenitureBid(state: HydratedUrGameState): number {
    return (state.primogeniture.bid ?? 0) + 1
}

export class HydratedBidPrimogeniture
    extends HydratableAction<typeof BidPrimogeniture>
    implements BidPrimogeniture
{
    declare type: ActionType.BidPrimogeniture
    declare playerId: string
    declare amount: number
    declare metadata?: BidPrimogenitureMetadata

    constructor(data: BidPrimogeniture) {
        super(data, BidPrimogenitureValidator)
    }

    // Bidding for primogeniture, instead of buying and selling: the bidder takes the card and
    // puts the bid on it, and any previous bid goes back.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(!settlementOf(state).turn.acted, 'You have bought or sold this turn')
        assert(this.amount >= minimumPrimogenitureBid(state), 'The bid must be higher')
        assert(state.money(this.playerId) >= this.amount, 'Not enough money')
        const { holderId, bid } = state.primogeniture
        if (bid !== undefined) state.getPlayerState(holderId).money += bid
        state.getPlayerState(this.playerId).money -= this.amount
        state.primogeniture = { holderId: this.playerId, bid: this.amount }
        endSettlementTurn(state, { passed: false })
        this.metadata = bid !== undefined ? { refund: { playerId: holderId, amount: bid } } : {}
    }

    static canBid(state: HydratedUrGameState, playerId: string): boolean {
        return (
            settlementTurnPlayerId(state) === playerId &&
            !settlementOf(state).turn.acted &&
            state.money(playerId) >= minimumPrimogenitureBid(state)
        )
    }
}

export type PassSettlement = Type.Static<typeof PassSettlement>
export const PassSettlement = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.PassSettlement), playerId: Type.String() })
    ])
)

export const PassSettlementValidator = Compile(PassSettlement)

export function isPassSettlement(action?: GameAction): action is PassSettlement {
    return action?.type === ActionType.PassSettlement
}

export class HydratedPassSettlement
    extends HydratableAction<typeof PassSettlement>
    implements PassSettlement
{
    declare type: ActionType.PassSettlement
    declare playerId: string

    constructor(data: PassSettlement) {
        super(data, PassSettlementValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(!settlementOf(state).turn.acted, 'End your turn instead')
        if (this.instructedBy !== undefined) lookAgain(state, this.playerId)
        endSettlementTurn(state, { passed: true })
    }

    static canPass(state: HydratedUrGameState, playerId: string): boolean {
        return settlementTurnPlayerId(state) === playerId && !settlementOf(state).turn.acted
    }
}

export type EndSettlementTurn = Type.Static<typeof EndSettlementTurn>
export const EndSettlementTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.EndSettlementTurn), playerId: Type.String() })
    ])
)

export const EndSettlementTurnValidator = Compile(EndSettlementTurn)

export function isEndSettlementTurn(action?: GameAction): action is EndSettlementTurn {
    return action?.type === ActionType.EndSettlementTurn
}

export class HydratedEndSettlementTurn
    extends HydratableAction<typeof EndSettlementTurn>
    implements EndSettlementTurn
{
    declare type: ActionType.EndSettlementTurn
    declare playerId: string

    constructor(data: EndSettlementTurn) {
        super(data, EndSettlementTurnValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(settlementTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(settlementOf(state).turn.acted, 'Pass instead')
        endSettlementTurn(state, { passed: false })
    }

    static canEnd(state: HydratedUrGameState, playerId: string): boolean {
        return settlementTurnPlayerId(state) === playerId && settlementOf(state).turn.acted
    }
}

export type EndSettlementMetadata = Type.Static<typeof EndSettlementMetadata>
export const EndSettlementMetadata = Type.Object({
    refund: BidPrimogenitureMetadata.properties.refund,
    activated: Type.Array(Type.Enum(KingdomId))
})

export type EndSettlement = Type.Static<typeof EndSettlement>
export const EndSettlement = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.EndSettlement),
            metadata: Type.Optional(EndSettlementMetadata)
        })
    ])
)

export const EndSettlementValidator = Compile(EndSettlement)

export function isEndSettlement(action?: GameAction): action is EndSettlement {
    return action?.type === ActionType.EndSettlement
}

export class HydratedEndSettlement
    extends HydratableAction<typeof EndSettlement>
    implements EndSettlement
{
    declare type: ActionType.EndSettlement
    declare metadata?: EndSettlementMetadata

    constructor(data: EndSettlement) {
        super(data, EndSettlementValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        this.metadata = endSettlement(state)
    }
}
