import { assert } from '@tabletop/common'
import {
    BuyLotAtPrice,
    activeDescendingSale,
    LowerLotPrice,
    finiteCashOwnedBy,
    PassDescendingSale,
    type AuctionAward,
    type DescendingSaleState,
    type EighteenXXTitleRules
} from '@tabletop/18xx'
import type { ModuleSession } from './moduleSession.js'

export type DescendingSaleSession = ModuleSession<
    DescendingSaleState & { machineState: string },
    Pick<EighteenXXTitleRules, 'descendingSaleRules'>
>

/** A lot still on sale, its price and where lowering takes it. */
export type DescendingSaleLot = {
    id: string
    price: number
    floor: number
    atFloor: boolean
    /** Its price once lowered, its floor at most. */
    loweredPrice: number
    timesLowered: number
}

const SaleActionTypes = ['BuyLotAtPrice', 'LowerLotPrice', 'PassDescendingSale']

/** The opening sale at falling prices, as 1848's private sale: buy, lower a price, or pass. */
export class DescendingSaleModule {
    constructor(private readonly session: DescendingSaleSession) {}

    /** The sale under way, if any. */
    model = $derived.by(() => {
        const rules = this.session.rules.descendingSaleRules
        return rules ? activeDescendingSale(this.session.state, rules) : undefined
    })
    active = $derived(!!this.model)
    /** The player whose purchase, cut or pass the sale awaits. */
    playerId = $derived(this.model?.playerId)
    /** What the player on turn has to buy with. */
    playerCash = $derived.by(() =>
        this.playerId
            ? finiteCashOwnedBy(this.session.state, { kind: 'player', playerId: this.playerId })
            : 0
    )
    ownTurn = $derived.by(() =>
        SaleActionTypes.some((type) => this.session.validActionTypes.includes(type))
    )
    canAct = $derived.by(() => this.session.interactive && this.ownTurn)
    /** Whether the rules let the player on turn pass, which decides whether Pass is offered. */
    passOffered = $derived.by(() => !!this.playerId && !!this.model?.canPass(this.playerId))
    /** The players who passed since the last purchase or cut; all passing pays the sold lots. */
    passedPlayerIds = $derived.by(() => this.model?.sale.passedPlayerIds ?? [])
    lots = $derived.by((): readonly DescendingSaleLot[] => {
        const model = this.model
        if (!model) return []
        return model.lots
            .filter((lot) => lot.id in model.sale.prices)
            .map((lot) => ({
                id: lot.id,
                price: model.price(lot.id),
                floor: model.rules.floor(lot.id),
                atFloor: model.atFloor(lot.id),
                loweredPrice: model.loweredPrice(lot.id),
                timesLowered: model.timesLowered(lot.id)
            }))
    })
    awards = $derived.by((): readonly AuctionAward[] => this.model?.sale.awards ?? [])
    /** Every lot of the sale in its listed order, those on sale and those sold. */
    lotIds = $derived.by((): readonly string[] => {
        const model = this.model
        if (!model) return []
        const listed = (id: string) =>
            id in model.sale.prices || model.sale.awards.some((award) => award.lotId === id)
        return model.lots.map((lot) => lot.id).filter(listed)
    })
    /** The acts of a turn that holds several, and how many of them are left to it (1839 §6). */
    turnActs = $derived(this.model?.rules.turnActs)
    actsLeft = $derived.by(() =>
        this.turnActs ? this.turnActs - (this.session.state.saleTurn?.acts ?? 0) : 0
    )
    /** Whether the player on turn must buy rather than lower a price. */
    mustBuy = $derived.by(() => !!this.playerId && !!this.model?.mustBuy(this.playerId))
    /** How far one cut lowers a price. */
    reduction = $derived(this.model?.rules.reduction ?? 0)

    timesLowered(lotId: string): number {
        return this.model?.timesLowered(lotId) ?? 0
    }

    canBuy(lotId: string): boolean {
        const playerId = this.playerId
        return this.canAct && !!playerId && !!this.model?.canBuy(playerId, lotId)
    }
    canLower(lotId: string): boolean {
        const playerId = this.playerId
        return this.canAct && !!playerId && !!this.model?.canLower(playerId, lotId)
    }
    get canPass(): boolean {
        return this.canAct && this.session.validActionTypes.includes('PassDescendingSale')
    }

    async buy(lotId: string) {
        assert(this.canBuy(lotId), 'This lot cannot be bought now')
        await this.session.applyAction(this.session.createPlayerAction(BuyLotAtPrice, { lotId }))
    }
    async lower(lotId: string) {
        assert(this.canLower(lotId), 'This lot’s price cannot be lowered now')
        await this.session.applyAction(this.session.createPlayerAction(LowerLotPrice, { lotId }))
    }
    async pass() {
        assert(this.canPass, 'Passing is unavailable')
        await this.session.applyAction(this.session.createPlayerAction(PassDescendingSale, {}))
    }
}
