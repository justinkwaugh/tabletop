import {
    AcceptExchange,
    ActionType,
    DeclineExchange,
    OfferExchange,
    WithdrawExchange,
    addGood,
    contentsOf,
    countIn,
    exchangeProblem,
    exchangeHolders,
    joinedBanks,
    mergeGoods,
    partnersOf,
    plain,
    reachablePlaces,
    type Exchange,
    type Good,
    type Goods,
    type Handover,
    type HolderId,
    type Holders,
    type PlaceId,
    type Terms,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { Asking } from './stagedSelection.js'
import { lessGoods, oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type Passage = {
    readonly from: HolderId
    readonly to: HolderId
    readonly ferried?: true
}

export class ExchangeDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    private exchanges: readonly Exchange[] = $derived.by(() =>
        this.session.isViewingHistory ? [] : this.session.gameState.exchanges
    )
    toAnswer: Exchange[] = $derived.by(() => {
        const { me } = this.session
        return this.exchanges.filter(({ toId }) => toId === me?.playerId)
    })
    asked: Exchange[] = $derived.by(() => {
        const { me } = this.session
        return this.exchanges.filter(({ fromId }) => fromId === me?.playerId)
    })

    // The one in hand, or the only one the player has on the tile.
    hand: Transporter | undefined = $derived.by(() => {
        const { cargo } = this.session
        if (!this.session.canAct(ActionType.OfferExchange)) return undefined
        return cargo.hand ?? (cargo.crew.length === 1 ? cargo.crew[0] : undefined)
    })
    partners: Transporter[] = $derived.by(() => {
        const { hand, session } = this
        return hand ? partnersOf(session.gameState, hand, session.land) : []
    })
    asking: Asking | undefined = $derived.by(() => {
        const asking = this.session.chosen('asking')
        return this.partners.some(({ id }) => id === asking?.otherId) ? asking : undefined
    })
    partner: Transporter | undefined = $derived.by(() =>
        this.partners.find(({ id }) => id === this.asking?.otherId)
    )

    isAsked({ id }: Transporter): boolean {
        return this.asked.some(
            ({ transporterId, otherId }) => transporterId === this.hand?.id && otherId === id
        )
    }

    turnTo({ id }: Transporter) {
        this.session.choose(
            'asking',
            this.asking?.otherId === id ? undefined : { otherId: id, handovers: [] }
        )
    }

    passages: Passage[] = $derived.by(() => {
        const { hand, partner } = this
        if (!hand || !partner) return []
        return [
            { from: hand.id, to: partner.id },
            { from: partner.id, to: hand.id },
            ...this.crossings(hand, partner)
        ]
    })

    private crossings(hand: Transporter, partner: Transporter): Passage[] {
        const { gameState, land } = this.session
        if (!land.isRiver(partner.place) || land.isRiver(hand.place)) return []
        const near = joinedBanks(gameState, hand.place, land)
        const across: PlaceId[] = []
        for (const place of reachablePlaces(gameState, partner.place, land)) {
            if (land.isRiver(place) || near.includes(place)) continue
            const joined = joinedBanks(gameState, place, land)
            if (!across.some((bank) => joined.includes(bank))) across.push(place)
        }
        return across.flatMap((bank): Passage[] => [
            { from: hand.place, to: bank, ferried: true },
            { from: bank, to: hand.place, ferried: true }
        ])
    }

    // What is there to give this way, less what is given another way already.
    private heldAt({ from, to, ferried }: Passage): { holder: HolderId; goods: Goods }[] {
        const { gameState, land } = this.session
        const holders: PlaceId[] = ferried ? joinedBanks(gameState, from, land) : [from]
        const elsewhere = (this.asking?.handovers ?? []).filter((handover) => handover.to !== to)
        return holders.map((holder) => {
            const given = elsewhere.filter((handover) => handover.from === holder)
            return {
                holder,
                goods: lessGoods(
                    plain(contentsOf(gameState, holder)),
                    mergeGoods(...given.map(({ goods }) => goods))
                )
            }
        })
    }

    stockOf(passage: Passage): Goods {
        return mergeGoods(...this.heldAt(passage).map(({ goods }) => goods))
    }

    givenOn(passage: Passage): Goods {
        const holders = this.heldAt(passage).map(({ holder }) => holder)
        const given = (this.asking?.handovers ?? []).filter(
            ({ from, to }) => holders.includes(from) && to === passage.to
        )
        return mergeGoods(...given.map(({ goods }) => goods))
    }

    add(passage: Passage, good: Good) {
        const { asking } = this
        if (!asking) return
        const { to } = passage
        const source = this.heldAt(passage).find(({ holder, goods }) => {
            const given = asking.handovers.find(
                (handover) => handover.from === holder && handover.to === to
            )
            return countIn(given?.goods ?? [], good) < countIn(goods, good)
        })
        if (!source) return
        const { holder: from } = source
        const known = asking.handovers.find(
            (handover) => handover.from === from && handover.to === to
        )
        this.rewrite([
            ...asking.handovers.filter((handover) => handover !== known),
            { from, to, goods: addGood(known?.goods ?? [], good) }
        ])
    }

    takeBack(passage: Passage, good: Good) {
        const { asking } = this
        const holders = this.heldAt(passage).map(({ holder }) => holder)
        const known = asking?.handovers.find(
            ({ from, to, goods }) =>
                holders.includes(from) && to === passage.to && countIn(goods, good) > 0
        )
        if (!asking || !known) return
        const goods = oneLess(known.goods, good)
        this.rewrite([
            ...asking.handovers.filter((handover) => handover !== known),
            ...(goods.length > 0 ? [{ ...known, goods }] : [])
        ])
    }

    private rewrite(handovers: readonly Handover[]) {
        if (this.asking) this.session.push('asking', { ...this.asking, handovers })
    }

    private terms: Terms | undefined = $derived.by(() => {
        const { asking, hand, partner } = this
        if (!asking || !hand || !partner) return undefined
        return {
            fromId: hand.playerId,
            toId: partner.playerId,
            transporterId: hand.id,
            otherId: partner.id,
            handovers: [...asking.handovers]
        }
    })
    holders: Holders = $derived.by(() =>
        this.terms ? this.holdersOf(this.terms) : { ahead: [], undecided: [] }
    )
    canAsk: boolean = $derived.by(() => {
        const { terms } = this
        const { gameState, land } = this.session
        if (!terms || !this.isFree(terms)) return false
        return exchangeProblem(gameState, terms, land) === undefined
    })

    async ask() {
        const { asking, hand, session } = this
        if (!asking || !hand || !this.canAsk) return
        await session.submit(
            session.createPlayerAction(OfferExchange, {
                transporterId: hand.id,
                otherId: asking.otherId,
                handovers: asking.handovers.map((handover) => ({ ...handover }))
            }),
            { tile: session.focus, hand: hand.id }
        )
    }

    holdersOf(terms: Terms): Holders {
        return exchangeHolders(this.session.gameState, terms, this.session.land)
    }

    isFree(terms: Terms): boolean {
        const { ahead, undecided } = this.holdersOf(terms)
        return ahead.length + undecided.length === 0
    }

    canAnswer: boolean = $derived.by(() => this.session.canAct(ActionType.DeclineExchange))

    async answer(exchange: Exchange, accepts: boolean) {
        const { session } = this
        const { id: exchangeId } = exchange
        if (!this.canAnswer || (accepts && !this.isFree(exchange))) return
        await session.submit(
            session.createPlayerAction(accepts ? AcceptExchange : DeclineExchange, { exchangeId })
        )
    }

    async withdraw({ id: exchangeId }: Exchange) {
        const { session } = this
        if (!session.canAct(ActionType.WithdrawExchange)) return
        await session.submit(session.createPlayerAction(WithdrawExchange, { exchangeId }))
    }
}
