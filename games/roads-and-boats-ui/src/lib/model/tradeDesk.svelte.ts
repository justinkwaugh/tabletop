import {
    AcceptTrade,
    ActionType,
    DeclineTrade,
    FinishTrading,
    MachineState,
    OfferTrade,
    WithdrawTrade,
    addGood,
    bargainProblem,
    canTrade,
    countIn,
    goodsToTrade,
    type Good,
    type Goods,
    type TradeOffer
} from '@tabletop/roads-and-boats'
import { Kept } from './kept.svelte.js'
import type { Dealing } from './stagedSelection.js'
import { oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession, Submission } from './session.svelte.js'

type Side = 'give' | 'take'

export class TradeDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    open: boolean = $derived.by(() => this.session.canAct(ActionType.OfferTrade))
    partners: string[] = $derived.by(() => {
        const { gameState, me, land } = this.session
        if (this.session.machineState !== MachineState.Trading) return []
        return gameState
            .inOrder()
            .map(({ playerId }) => playerId)
            .filter((playerId) => playerId !== me?.playerId && canTrade(gameState, playerId, land))
    })
    private readonly last = new Kept<string>(() => this.session.decision)
    dealing: Dealing | undefined = $derived.by(() => {
        const { partners, last, session } = this
        const toId = partners.find((partner) => partner === last.value) ?? partners.at(0)
        const untouched = toId === undefined ? undefined : { toId, give: [], take: [] }
        return session.chosen('dealing') ?? untouched
    })

    stockOf(playerId: string | undefined): Goods {
        if (playerId === undefined) return []
        return goodsToTrade(this.session.gameState, playerId, this.session.land)
    }

    dealWith(toId: string) {
        this.session.choose('dealing', { toId, give: this.dealing?.give ?? [], take: [] })
    }

    add(side: Side, good: Good) {
        const { dealing, session } = this
        if (!dealing) return
        const holder = side === 'give' ? session.me?.playerId : dealing.toId
        if (countIn(dealing[side], good) >= countIn(this.stockOf(holder), good)) return
        this.redeal(dealing, side, addGood(dealing[side], good))
    }

    takeBack(side: Side, good: Good) {
        const { dealing } = this
        if (dealing) this.redeal(dealing, side, oneLess(dealing[side], good))
    }

    private redeal(dealing: Dealing, side: Side, goods: Goods) {
        this.session.push('dealing', { ...dealing, [side]: goods })
    }

    private async submit(action: Submission) {
        if (this.dealing) this.last.keep(this.dealing.toId)
        await this.session.submit(action)
    }

    canOffer: boolean = $derived.by(() => {
        const { me, gameState } = this.session
        if (!this.open || !me || !this.dealing) return false
        return bargainProblem(gameState, { fromId: me.playerId, ...this.dealing }) === undefined
    })

    async offer() {
        const { session, dealing } = this
        if (!dealing || !this.canOffer) return
        await this.submit(session.createPlayerAction(OfferTrade, { ...dealing }))
    }

    offers: readonly TradeOffer[] = $derived.by(() => this.session.gameState.offers)

    canAccept(offer: TradeOffer): boolean {
        const { session } = this
        return (
            session.canAct(ActionType.AcceptTrade) &&
            bargainProblem(session.gameState, offer) === undefined
        )
    }

    canAnswer: boolean = $derived.by(() => this.session.canAct(ActionType.DeclineTrade))

    async answer({ id: offerId }: TradeOffer, accepts: boolean) {
        const { session } = this
        if (!this.canAnswer) return
        await this.submit(
            session.createPlayerAction(accepts ? AcceptTrade : DeclineTrade, { offerId })
        )
    }

    async withdraw({ id: offerId }: TradeOffer) {
        const { session } = this
        if (!this.open) return
        await this.submit(session.createPlayerAction(WithdrawTrade, { offerId }))
    }

    async finish() {
        const { session } = this
        if (!this.open) return
        await session.submit(session.createPlayerAction(FinishTrading, {}))
    }
}
