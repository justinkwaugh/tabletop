import {
    AcceptExchange,
    ActionType,
    DeclineExchange,
    OfferExchange,
    WithdrawExchange,
    contentsOf,
    countIn,
    exchangeProblem,
    exchangeWaitsFor,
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
    type PlaceId,
    type Terms,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { Asking } from './stagedSelection.js'
import { oneLess } from './worth.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type Passage = {
    readonly from: HolderId
    readonly to: HolderId
    readonly ferried?: true
}

const samePassage = (a: Passage, b: Passage) => a.from === b.from && a.to === b.to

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
    private hand: Transporter | undefined = $derived.by(() => {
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
        const { session, hand } = this
        if (hand && !session.cargo.hand) session.cargo.take(hand)
        session.choose(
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
        const reached = reachablePlaces(gameState, hand.place, land)
        const [across] = reachablePlaces(gameState, partner.place, land).filter(
            (place) => !land.isRiver(place) && !reached.includes(place)
        )
        if (across === undefined) return []
        return [
            { from: hand.place, to: across, ferried: true },
            { from: across, to: hand.place, ferried: true }
        ]
    }

    private heldAt({ from, ferried }: Passage): { holder: HolderId; goods: Goods }[] {
        const { gameState, land } = this.session
        const holders: PlaceId[] = ferried ? joinedBanks(gameState, from, land) : [from]
        return holders.map((holder) => ({ holder, goods: plain(contentsOf(gameState, holder)) }))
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
            const given = asking.handovers.find((handover) =>
                samePassage(handover, { from: holder, to })
            )
            return countIn(given?.goods ?? [], good) < countIn(goods, good)
        })
        if (!source) return
        const way = { from: source.holder, to }
        const known = asking.handovers.find((handover) => samePassage(handover, way))
        const goods = mergeGoods(known?.goods ?? [], [{ good, count: 1 }])
        this.rewrite([
            ...asking.handovers.filter((handover) => handover !== known),
            { ...way, goods }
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
    problem: string | undefined = $derived.by(() =>
        this.terms
            ? exchangeProblem(this.session.gameState, this.terms, this.session.land)
            : 'Choose the goods'
    )
    ahead: string[] = $derived.by(() => (this.terms ? this.heldUpBy(this.terms) : []))

    async ask() {
        const { asking, hand, session } = this
        if (!asking || !hand || this.problem !== undefined || this.ahead.length > 0) return
        await session.submit(
            session.createPlayerAction(OfferExchange, {
                transporterId: hand.id,
                otherId: asking.otherId,
                handovers: asking.handovers.map((handover) => ({ ...handover }))
            }),
            { tile: session.focus, hand: hand.id }
        )
    }

    heldUpBy(terms: Terms): string[] {
        return exchangeWaitsFor(this.session.gameState, terms, this.session.land)
    }

    async answer(exchange: Exchange, accepts: boolean) {
        const { session } = this
        const { id: exchangeId } = exchange
        if (!session.canAct(ActionType.AcceptExchange)) return
        if (accepts && this.heldUpBy(exchange).length > 0) return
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
