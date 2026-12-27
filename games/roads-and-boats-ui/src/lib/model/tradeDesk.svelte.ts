import {
    AcceptTrade,
    DeclineTrade,
    FinishTrading,
    MachineState,
    OfferTrade,
    WithdrawTrade,
    bargainProblem,
    canTrade,
    countIn,
    goodsToTrade,
    mergeGoods,
    type Good,
    type Goods,
    type TradeOffer
} from '@tabletop/roads-and-boats'
import type { Dealing } from './stagedSelection.js'
import { oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

type Side = 'give' | 'take'

export class TradeDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.Trading
    )
    partners: string[] = $derived.by(() => {
        const { gameState, me, land } = this.session
        if (this.session.machineState !== MachineState.Trading) return []
        return gameState
            .inOrder()
            .map(({ playerId }) => playerId)
            .filter((playerId) => playerId !== me?.playerId && canTrade(gameState, playerId, land))
    })
    dealing: Dealing = $derived.by(
        () => this.session.chosen('dealing') ?? { toId: this.partners[0] ?? '', give: [], take: [] }
    )

    stockOf(playerId: string | undefined): Goods {
        if (playerId === undefined) return []
        return goodsToTrade(this.session.gameState, playerId, this.session.land)
    }

    dealWith(toId: string) {
        this.session.choose('dealing', { toId, give: this.dealing.give, take: [] })
    }

    add(side: Side, good: Good) {
        const { dealing, session } = this
        const holder = side === 'give' ? session.me?.playerId : dealing.toId
        if (countIn(dealing[side], good) >= countIn(this.stockOf(holder), good)) return
        this.redeal(side, mergeGoods(dealing[side], [{ good, count: 1 }]))
    }

    takeBack(side: Side, good: Good) {
        this.redeal(side, oneLess(this.dealing[side], good))
    }

    private redeal(side: Side, goods: Goods) {
        this.session.push('dealing', { ...this.dealing, [side]: goods })
    }

    canOffer: boolean = $derived.by(() => {
        const { me, gameState } = this.session
        if (!this.open || !me) return false
        return bargainProblem(gameState, { fromId: me.playerId, ...this.dealing }) === undefined
    })

    async offer() {
        const { session, dealing } = this
        if (!this.canOffer) return
        await session.submit(session.createPlayerAction(OfferTrade, { ...dealing }))
    }

    offers: readonly TradeOffer[] = $derived.by(() => this.session.gameState.offers)

    canAccept(offer: TradeOffer): boolean {
        return this.open && bargainProblem(this.session.gameState, offer) === undefined
    }

    async answer({ id: offerId }: TradeOffer, accepts: boolean) {
        const { session } = this
        if (!this.open) return
        await session.submit(
            session.createPlayerAction(accepts ? AcceptTrade : DeclineTrade, { offerId })
        )
    }

    async withdraw({ id: offerId }: TradeOffer) {
        const { session } = this
        if (!this.open) return
        await session.submit(session.createPlayerAction(WithdrawTrade, { offerId }))
    }

    async finish() {
        const { session } = this
        if (!this.open) return
        await session.submit(session.createPlayerAction(FinishTrading, {}))
    }
}
