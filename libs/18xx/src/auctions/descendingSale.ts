import * as Type from 'typebox'
import { playersFollowing } from './auctionTurnOrder.js'
import { assert, assertExists, type GameState } from '@tabletop/common'
import { CashPayment, settleCashPayments } from '../finance/cashPayments.js'
import { finiteCashOwnedBy, type FinancialState } from '../finance/finance.js'
import { AuctionAward, type AuctionLot } from './waterfallAuction.js'

const Id = Type.String({ minLength: 1 })

/**
 * An opening sale at falling prices, as 1848's private sale (§3.1): in turn each player buys any
 * lot at its price, lowers one lot's price a step towards its floor, or passes where allowed.
 */
export const DescendingSale = Type.Object(
    {
        /** Each unsold lot's price, by lot. */
        prices: Type.Record(Id, Type.Integer({ minimum: 0 })),
        playerId: Id,
        /** The players who have passed since anyone last bought or lowered a price. */
        passedPlayerIds: Type.Array(Id, { uniqueItems: true }),
        awards: Type.Array(AuctionAward),
        completed: Type.Boolean()
    },
    { additionalProperties: false }
)
export type DescendingSale = Type.Static<typeof DescendingSale>

/** A turn of several acts under way, as 1839's private auction turns have two (§6). */
export const SaleTurn = Type.Object(
    {
        acts: Type.Integer({ minimum: 0 }),
        /** The lots lowered this turn, which its player may not buy in it. */
        loweredLotIds: Type.Array(Id, { uniqueItems: true }),
        /** The lots that stood at nothing as the turn began, which are bought before any is lowered. */
        freeLotIds: Type.Array(Id, { uniqueItems: true }),
        /** Whether another player could afford a lot as the turn began. */
        othersCouldBuy: Type.Boolean()
    },
    { additionalProperties: false }
)
export type SaleTurn = Type.Static<typeof SaleTurn>
export const SaleTurnFields = { saleTurn: Type.Optional(SaleTurn) }
export const DescendingSaleFields = { descendingSale: Type.Optional(DescendingSale) }
export type DescendingSaleState = FinancialState &
    Pick<GameState, 'players' | 'activePlayerIds' | 'turnManager'> &
    Type.Static<Type.TObject<typeof DescendingSaleFields & typeof SaleTurnFields>>

export interface DescendingSaleRules {
    /** The lots on sale, each at its starting price. */
    lots(state: FinancialState): readonly AuctionLot[]
    /** The lowest price a lot's price may be lowered to. */
    floor(lotId: string): number
    /** How far one turn lowers a price. */
    reduction: number
    award(state: DescendingSaleState, award: AuctionAward): void
    /** What the sold lots pay their owners when every player passes in turn, the sale going on. */
    income(state: DescendingSaleState): CashPayment[]
    /**
     * How many acts, each a purchase or a lowered price, make a turn without passing, as 1839's
     * two (§6); one act or a pass unless given. A lot lowered in the turn is not bought in it, and
     * a lot that stood at nothing as the turn began is bought first, and no price is lowered while
     * the player could buy one and no other player could as the turn began.
     */
    turnActs?: number
    /**
     * The players in the order the first stock round starts in; from the player after the last
     * buyer unless given.
     */
    firstRoundOrder?(state: DescendingSaleState): readonly string[]
}

export const DescendingSaleResolution = Type.Union([
    Type.Object(
        { kind: Type.Literal('income'), payments: Type.Array(CashPayment) },
        { additionalProperties: false }
    ),
    Type.Object({ kind: Type.Literal('complete') }, { additionalProperties: false })
])
export type DescendingSaleResolution = Type.Static<typeof DescendingSaleResolution>

export class DescendingSaleModel {
    constructor(
        private readonly state: DescendingSaleState,
        readonly rules: DescendingSaleRules
    ) {}
    get sale(): DescendingSale {
        assertExists(this.state.descendingSale, 'The descending sale is missing')
        return this.state.descendingSale
    }
    get lots(): readonly AuctionLot[] {
        return this.rules.lots(this.state)
    }
    get remainingLotIds(): string[] {
        return Object.keys(this.sale.prices)
    }
    get playerId(): string {
        return this.sale.playerId
    }
    price(lotId: string): number {
        const price = this.sale.prices[lotId]
        assertExists(price, `Lot ${lotId} is not on sale`)
        return price
    }
    atFloor(lotId: string): boolean {
        return this.price(lotId) <= this.rules.floor(lotId)
    }
    /** What lowering the lot once leaves its price at. */
    loweredPrice(lotId: string): number {
        return Math.max(this.rules.floor(lotId), this.price(lotId) - this.rules.reduction)
    }
    /** How many times a lot's price was lowered, on sale or sold; a last cut to the floor counts once. */
    timesLowered(lotId: string): number {
        const start = this.lots.find((lot) => lot.id === lotId)?.price
        const price =
            this.sale.prices[lotId] ??
            this.sale.awards.find((award) => award.lotId === lotId)?.price
        if (start === undefined || price === undefined || !this.rules.reduction) return 0
        return Math.ceil((start - price) / this.rules.reduction)
    }
    ownsLot(playerId: string): boolean {
        return this.sale.awards.some((award) => award.playerId === playerId)
    }
    canBuy(playerId: string, lotId: string): boolean {
        return (
            this.acting(playerId) &&
            lotId in this.sale.prices &&
            (!this.freeLotIds.length || this.freeLotIds.includes(lotId)) &&
            !this.state.saleTurn?.loweredLotIds.includes(lotId) &&
            this.price(lotId) <= finiteCashOwnedBy(this.state, { kind: 'player', playerId })
        )
    }
    canLower(playerId: string, lotId: string): boolean {
        return (
            this.acting(playerId) &&
            lotId in this.sale.prices &&
            !this.atFloor(lotId) &&
            !this.mustBuy(playerId)
        )
    }
    /** The unsold lots that stood at nothing as the turn began, bought before anything else. */
    private get freeLotIds(): string[] {
        return this.state.saleTurn?.freeLotIds.filter((lotId) => lotId in this.sale.prices) ?? []
    }
    /** Whether the turn's player must buy rather than lower a price (1839 §6). */
    mustBuy(playerId: string): boolean {
        const turn = this.state.saleTurn
        if (!turn) return false
        return (
            this.freeLotIds.length > 0 ||
            (!turn.othersCouldBuy &&
                this.remainingLotIds.some((lotId) => this.canBuy(playerId, lotId)))
        )
    }
    /**
     * A player may pass who owns a lot, or once every price is at its floor while someone owns
     * one; otherwise they must buy or lower a price (§3.1.2, §3.1.3).
     */
    canPass(playerId: string): boolean {
        return (
            this.acting(playerId) &&
            !this.rules.turnActs &&
            (this.ownsLot(playerId) ||
                (this.sale.awards.length > 0 &&
                    this.remainingLotIds.every((lotId) => this.atFloor(lotId))))
        )
    }
    buy(playerId: string, lotId: string): AuctionAward {
        assert(this.canBuy(playerId, lotId), 'Invalid lot purchase')
        const award = { lotId, playerId, price: this.price(lotId) }
        delete this.sale.prices[lotId]
        this.rules.award(this.state, award)
        this.sale.awards.push(award)
        this.sale.passedPlayerIds = []
        this.endAct(playerId)
        return award
    }
    lower(playerId: string, lotId: string): { from: number; to: number } {
        assert(this.canLower(playerId, lotId), 'Invalid price reduction')
        const from = this.price(lotId)
        const to = this.loweredPrice(lotId)
        this.sale.prices[lotId] = to
        this.sale.passedPlayerIds = []
        if (this.state.saleTurn && !this.state.saleTurn.loweredLotIds.includes(lotId))
            this.state.saleTurn.loweredLotIds.push(lotId)
        this.endAct(playerId)
        return { from, to }
    }
    pass(playerId: string): void {
        assert(this.canPass(playerId), 'Invalid pass')
        this.sale.passedPlayerIds.push(playerId)
        this.sale.playerId = this.nextPlayer(playerId)
    }
    resolution(): DescendingSaleResolution | undefined {
        if (this.sale.completed) return undefined
        if (!this.remainingLotIds.length) return { kind: 'complete' }
        // Those still in the game, who are in the turn order, have all passed.
        if (this.sale.passedPlayerIds.length === this.state.turnManager.turnOrder.length)
            return { kind: 'income', payments: this.rules.income(this.state) }
        return undefined
    }
    resolve(): DescendingSaleResolution {
        const resolution = this.resolution()
        assertExists(resolution, 'No sale consequence is pending')
        if (resolution.kind === 'income') {
            settleCashPayments(this.state, resolution.payments)
            this.sale.passedPlayerIds = []
        } else {
            this.sale.completed = true
            delete this.state.saleTurn
        }
        return resolution
    }
    /**
     * The player leaves the sale as they leave the game, before the turn order loses them: their
     * pass goes, and their turn to the next player.
     */
    leave(playerId: string): void {
        this.sale.passedPlayerIds = this.sale.passedPlayerIds.filter((id) => id !== playerId)
        if (!this.sale.completed && this.sale.playerId === playerId)
            this.startTurn(this.nextPlayer(playerId), playerId)
    }
    /** Starts the player's turn, where turns hold several acts, with any leaving player gone. */
    startTurn(playerId: string, leavingId?: string): void {
        this.sale.playerId = playerId
        if (!this.rules.turnActs) return
        const affordable = (id: string) => {
            const cash = finiteCashOwnedBy(this.state, { kind: 'player', playerId: id })
            return this.remainingLotIds.some((lotId) => this.price(lotId) <= cash)
        }
        this.state.saleTurn = {
            acts: 0,
            loweredLotIds: [],
            freeLotIds: this.remainingLotIds.filter((lotId) => this.price(lotId) === 0),
            othersCouldBuy: this.state.turnManager.turnOrder.some(
                (id) => id !== playerId && id !== leavingId && affordable(id)
            )
        }
    }
    /** Ends an act, and the turn with its last act or when no act is left to it. */
    private endAct(playerId: string): void {
        const turn = this.state.saleTurn
        if (turn && this.rules.turnActs) {
            turn.acts++
            const acts = this.remainingLotIds.some(
                (lotId) => this.canBuy(playerId, lotId) || this.canLower(playerId, lotId)
            )
            if (turn.acts < this.rules.turnActs && (acts || !this.remainingLotIds.length)) return
        }
        this.startTurn(this.nextPlayer(playerId))
    }
    private acting(playerId: string): boolean {
        return !this.sale.completed && !this.resolution() && playerId === this.sale.playerId
    }
    private nextPlayer(playerId: string): string {
        return playersFollowing(this.state.turnManager.turnOrder, playerId)[0]
    }
}

/** The opening sale with every lot at its starting price, the first player to act. */
export function openDescendingSale(
    state: FinancialState,
    rules: DescendingSaleRules,
    playerId: string
): DescendingSale {
    return {
        prices: Object.fromEntries(rules.lots(state).map((lot) => [lot.id, lot.price])),
        playerId,
        passedPlayerIds: [],
        awards: [],
        completed: false
    }
}

/** Opens the sale with the player's turn started. */
export function beginDescendingSale(
    state: DescendingSaleState,
    rules: DescendingSaleRules,
    playerId: string
): void {
    state.descendingSale = openDescendingSale(state, rules, playerId)
    new DescendingSaleModel(state, rules).startTurn(playerId)
}

export function activeDescendingSale(
    state: DescendingSaleState & { machineState: string },
    rules: DescendingSaleRules
): DescendingSaleModel | undefined {
    return state.descendingSale &&
        !state.descendingSale.completed &&
        state.machineState === 'DescendingSale'
        ? new DescendingSaleModel(state, rules)
        : undefined
}

export function requireActiveDescendingSale(
    state: DescendingSaleState & { machineState: string },
    rules: DescendingSaleRules
): DescendingSaleModel {
    const model = activeDescendingSale(state, rules)
    assertExists(model, 'The descending sale is not active')
    return model
}

export function validateDescendingSale(state: {
    machineState: string
    descendingSale?: DescendingSale
    players: readonly { playerId: string }[]
    companies: readonly { id: string }[]
}): void {
    const sale = state.descendingSale
    if (!sale) return
    assert(
        sale.completed !== (state.machineState === 'DescendingSale'),
        'Descending sale progress must match its state'
    )
    assert(
        state.players.some((player) => player.playerId === sale.playerId),
        'Unknown player in the sale'
    )
    assert(
        Object.keys(sale.prices).every((id) =>
            state.companies.some((company) => company.id === id)
        ),
        'Unknown lot on sale'
    )
}
