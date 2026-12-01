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
export const DescendingSaleFields = { descendingSale: Type.Optional(DescendingSale) }
export type DescendingSaleState = FinancialState &
    Pick<GameState, 'players' | 'activePlayerIds' | 'turnManager'> &
    Type.Static<Type.TObject<typeof DescendingSaleFields>>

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
    ownsLot(playerId: string): boolean {
        return this.sale.awards.some((award) => award.playerId === playerId)
    }
    canBuy(playerId: string, lotId: string): boolean {
        return (
            this.acting(playerId) &&
            lotId in this.sale.prices &&
            this.price(lotId) <= finiteCashOwnedBy(this.state, { kind: 'player', playerId })
        )
    }
    canLower(playerId: string, lotId: string): boolean {
        return this.acting(playerId) && lotId in this.sale.prices && !this.atFloor(lotId)
    }
    /**
     * A player may pass who owns a lot, or once every price is at its floor while someone owns
     * one; otherwise they must buy or lower a price (§3.1.2, §3.1.3).
     */
    canPass(playerId: string): boolean {
        return (
            this.acting(playerId) &&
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
        this.sale.playerId = this.nextPlayer(playerId)
        return award
    }
    lower(playerId: string, lotId: string): { from: number; to: number } {
        assert(this.canLower(playerId, lotId), 'Invalid price reduction')
        const from = this.price(lotId)
        const to = this.loweredPrice(lotId)
        this.sale.prices[lotId] = to
        this.sale.passedPlayerIds = []
        this.sale.playerId = this.nextPlayer(playerId)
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
        if (this.sale.passedPlayerIds.length === this.state.players.length)
            return { kind: 'income', payments: this.rules.income(this.state) }
        return undefined
    }
    resolve(): DescendingSaleResolution {
        const resolution = this.resolution()
        assertExists(resolution, 'No sale consequence is pending')
        if (resolution.kind === 'income') {
            settleCashPayments(this.state, resolution.payments)
            this.sale.passedPlayerIds = []
        } else this.sale.completed = true
        return resolution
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
