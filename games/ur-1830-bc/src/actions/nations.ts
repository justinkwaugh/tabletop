import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import {
    acquireNation,
    divisionOf,
    endPassRound,
    laterNationIds,
    makeOffer,
    minimumNationBid,
    minimumOffer,
    nationBidding,
    settleOffers,
    treatyNationId,
    treatyPrice
} from '../model/nations.js'
import { startSettlement } from '../model/rounds.js'

function currentTurnPlayerId(state: HydratedUrGameState): string | undefined {
    return state.turnManager.currentTurn()?.playerId
}

function endDivisionTurn(state: HydratedUrGameState, { passed }: { passed: boolean }) {
    const division = divisionOf(state)
    division.passesInRow = passed ? division.passesInRow + 1 : 0
    state.turnManager.endTurn(state.actionCount)
}

const PlayerAction = Type.Omit(GameAction, ['playerId'])

export type AcquireNationMetadata = Type.Static<typeof AcquireNationMetadata>
export const AcquireNationMetadata = Type.Object({ price: Type.Integer({ minimum: 0 }) })

export type AcquireNation = Type.Static<typeof AcquireNation>
export const AcquireNation = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AcquireNation),
            playerId: Type.String(),
            nationId: Type.Enum(NationId),
            metadata: Type.Optional(AcquireNationMetadata)
        })
    ])
)

export const AcquireNationValidator = Compile(AcquireNation)

export function isAcquireNation(action?: GameAction): action is AcquireNation {
    return action?.type === ActionType.AcquireNation
}

export class HydratedAcquireNation
    extends HydratableAction<typeof AcquireNation>
    implements AcquireNation
{
    declare type: ActionType.AcquireNation
    declare playerId: string
    declare nationId: NationId
    declare metadata?: AcquireNationMetadata

    constructor(data: AcquireNation) {
        super(data, AcquireNationValidator)
    }

    // Dividing the independent nations: acquire the treaty nation for its treaty price.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(currentTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(treatyNationId(state) === this.nationId, 'Only the treaty nation can be acquired')
        assert(state.nation(this.nationId).offers.length === 0, 'That nation has offers')
        const price = treatyPrice(state, this.nationId)
        assert(state.money(this.playerId) >= price, 'Not enough money')
        state.getPlayerState(this.playerId).money -= price
        acquireNation(state, this.playerId, this.nationId, { paid: price })
        endDivisionTurn(state, { passed: false })
        this.metadata = { price }
    }

    static canAcquire(state: HydratedUrGameState, playerId: string): boolean {
        const nationId = treatyNationId(state)
        return (
            currentTurnPlayerId(state) === playerId &&
            nationId !== undefined &&
            state.money(playerId) >= treatyPrice(state, nationId)
        )
    }
}

export type OfferForNation = Type.Static<typeof OfferForNation>
export const OfferForNation = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OfferForNation),
            playerId: Type.String(),
            nationId: Type.Enum(NationId),
            amount: Type.Integer({ minimum: 1 })
        })
    ])
)

export const OfferForNationValidator = Compile(OfferForNation)

export function isOfferForNation(action?: GameAction): action is OfferForNation {
    return action?.type === ActionType.OfferForNation
}

export class HydratedOfferForNation
    extends HydratableAction<typeof OfferForNation>
    implements OfferForNation
{
    declare type: ActionType.OfferForNation
    declare playerId: string
    declare nationId: NationId
    declare amount: number

    constructor(data: OfferForNation) {
        super(data, OfferForNationValidator)
    }

    // Making an offer on a later nation: at least 5 SPL above its treaty price or the previous
    // offer; the money is set aside.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(currentTurnPlayerId(state) === this.playerId, 'It is not your turn')
        assert(laterNationIds(state).includes(this.nationId), 'Offers are for later nations')
        assert(this.amount >= minimumOffer(state, this.nationId), 'The offer is too low')
        const nation = state.nation(this.nationId)
        const own =
            nation.offers.at(-1)?.playerId === this.playerId ? nation.offers.at(-1) : undefined
        assert(state.money(this.playerId) + (own?.amount ?? 0) >= this.amount, 'Not enough money')
        makeOffer(state, this.playerId, this.nationId, this.amount)
        endDivisionTurn(state, { passed: false })
    }

    static canOffer(state: HydratedUrGameState, playerId: string): boolean {
        return (
            currentTurnPlayerId(state) === playerId &&
            laterNationIds(state).some(
                (nationId) => state.money(playerId) >= minimumOffer(state, nationId)
            )
        )
    }
}

export type PassNations = Type.Static<typeof PassNations>
export const PassNations = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.PassNations), playerId: Type.String() })
    ])
)

export const PassNationsValidator = Compile(PassNations)

export function isPassNations(action?: GameAction): action is PassNations {
    return action?.type === ActionType.PassNations
}

export class HydratedPassNations
    extends HydratableAction<typeof PassNations>
    implements PassNations
{
    declare type: ActionType.PassNations
    declare playerId: string

    constructor(data: PassNations) {
        super(data, PassNationsValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(currentTurnPlayerId(state) === this.playerId, 'It is not your turn')
        endDivisionTurn(state, { passed: true })
    }
}

export type BidForNation = Type.Static<typeof BidForNation>
export const BidForNation = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BidForNation),
            playerId: Type.String(),
            amount: Type.Integer({ minimum: 1 })
        })
    ])
)

export const BidForNationValidator = Compile(BidForNation)

export function isBidForNation(action?: GameAction): action is BidForNation {
    return action?.type === ActionType.BidForNation
}

export class HydratedBidForNation
    extends HydratableAction<typeof BidForNation>
    implements BidForNation
{
    declare type: ActionType.BidForNation
    declare playerId: string
    declare amount: number

    constructor(data: BidForNation) {
        super(data, BidForNationValidator)
    }

    // Each bid is at least 5 SPL higher than the previous.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const bidding = nationBidding(state)
        assert(bidding.currentBidderId === this.playerId, 'It is not your bid')
        assert(this.amount >= minimumNationBid(state), 'The bid is too low')
        assert(state.money(this.playerId) >= this.amount, 'Not enough money')
        const division = divisionOf(state)
        assertExists(division.auction, 'A nation is up for auction')
        division.auction.bidding = bidding.bid(this.playerId, this.amount)
    }

    static canBid(state: HydratedUrGameState, playerId: string): boolean {
        return (
            nationBidding(state).currentBidderId === playerId &&
            state.money(playerId) >= minimumNationBid(state)
        )
    }
}

export type DeclineNation = Type.Static<typeof DeclineNation>
export const DeclineNation = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.DeclineNation), playerId: Type.String() })
    ])
)

export const DeclineNationValidator = Compile(DeclineNation)

export function isDeclineNation(action?: GameAction): action is DeclineNation {
    return action?.type === ActionType.DeclineNation
}

export class HydratedDeclineNation
    extends HydratableAction<typeof DeclineNation>
    implements DeclineNation
{
    declare type: ActionType.DeclineNation
    declare playerId: string

    constructor(data: DeclineNation) {
        super(data, DeclineNationValidator)
    }

    // A player who declines to bid drops out of the auction.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const bidding = nationBidding(state)
        assert(bidding.currentBidderId === this.playerId, 'It is not your bid')
        const division = divisionOf(state)
        assertExists(division.auction, 'A nation is up for auction')
        division.auction.bidding = bidding.pass(this.playerId)
    }
}

export type SettleNationMetadata = Type.Static<typeof SettleNationMetadata>
export const SettleNationMetadata = Type.Object({
    kind: Type.Union([
        Type.Literal('sole'),
        Type.Literal('auctionOpened'),
        Type.Literal('auctionWon')
    ]),
    nationId: Type.Enum(NationId),
    playerId: Type.Optional(Type.String()),
    bidderIds: Type.Optional(Type.Array(Type.String())),
    amount: Type.Integer({ minimum: 0 })
})

export type SettleNation = Type.Static<typeof SettleNation>
export const SettleNation = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SettleNation),
            metadata: Type.Optional(SettleNationMetadata)
        })
    ])
)

export const SettleNationValidator = Compile(SettleNation)

export function isSettleNation(action?: GameAction): action is SettleNation {
    return action?.type === ActionType.SettleNation
}

export class HydratedSettleNation
    extends HydratableAction<typeof SettleNation>
    implements SettleNation
{
    declare type: ActionType.SettleNation
    declare metadata?: SettleNationMetadata

    constructor(data: SettleNation) {
        super(data, SettleNationValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        this.metadata = settleOffers(state)
    }
}

export type EndPassRoundMetadata = Type.Static<typeof EndPassRoundMetadata>
export const EndPassRoundMetadata = Type.Object({
    kind: Type.Union([
        Type.Literal('ashurCheaper'),
        Type.Literal('ashurFree'),
        Type.Literal('tribute')
    ]),
    price: Type.Optional(Type.Integer({ minimum: 0 })),
    playerId: Type.Optional(Type.String()),
    payments: Type.Optional(
        Type.Array(
            Type.Object({
                playerId: Type.String(),
                nationId: Type.Enum(NationId),
                amount: Type.Integer({ minimum: 0 })
            })
        )
    )
})

export type EndPassRound = Type.Static<typeof EndPassRound>
export const EndPassRound = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.EndPassRound),
            metadata: Type.Optional(EndPassRoundMetadata)
        })
    ])
)

export const EndPassRoundValidator = Compile(EndPassRound)

export function isEndPassRound(action?: GameAction): action is EndPassRound {
    return action?.type === ActionType.EndPassRound
}

export class HydratedEndPassRound
    extends HydratableAction<typeof EndPassRound>
    implements EndPassRound
{
    declare type: ActionType.EndPassRound
    declare metadata?: EndPassRoundMetadata

    constructor(data: EndPassRound) {
        super(data, EndPassRoundValidator)
    }

    // All players passed in a row. Free Ashur goes to the player whose turn it is, and the
    // turn passes to the next player.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(divisionOf(state).passesInRow >= state.players.length, 'Not everyone has passed')
        const nextPlayerId = state.turnManager.nextPlayer(state.turnManager.lastPlayer())
        const outcome = endPassRound(state, nextPlayerId)
        if (outcome.kind === 'ashurFree') {
            state.turnManager.startTurn(nextPlayerId, state.actionCount)
            state.turnManager.endTurn(state.actionCount)
        }
        this.metadata = outcome
    }
}

export type GrantPrimogenitureMetadata = Type.Static<typeof GrantPrimogenitureMetadata>
export const GrantPrimogenitureMetadata = Type.Object({ playerId: Type.String() })

export type GrantPrimogeniture = Type.Static<typeof GrantPrimogeniture>
export const GrantPrimogeniture = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.GrantPrimogeniture),
            metadata: Type.Optional(GrantPrimogenitureMetadata)
        })
    ])
)

export const GrantPrimogenitureValidator = Compile(GrantPrimogeniture)

export function isGrantPrimogeniture(action?: GameAction): action is GrantPrimogeniture {
    return action?.type === ActionType.GrantPrimogeniture
}

export class HydratedGrantPrimogeniture
    extends HydratableAction<typeof GrantPrimogeniture>
    implements GrantPrimogeniture
{
    declare type: ActionType.GrantPrimogeniture
    declare metadata?: GrantPrimogenitureMetadata

    constructor(data: GrantPrimogeniture) {
        super(data, GrantPrimogenitureValidator)
    }

    // Once every nation is acquired, the player whose turn it is takes the primogeniture card
    // and the first round begins.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(treatyNationId(state) === undefined, 'Every nation has been acquired')
        const playerId = state.turnManager.nextPlayer(state.turnManager.lastPlayer())
        state.primogeniture = { holderId: playerId }
        delete state.division
        startSettlement(state)
        this.metadata = { playerId }
    }
}
