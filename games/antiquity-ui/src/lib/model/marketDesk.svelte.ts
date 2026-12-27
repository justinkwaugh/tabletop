import {
    AcceptOffer,
    ActionType,
    BuildingType,
    DeclineOffer,
    GOODS,
    MARKET_RATE,
    OfferTrade,
    TradeWithBank,
    WithdrawOffer,
    acceptProblem,
    bankProblem,
    countGoods,
    hasMarket,
    marketToMan,
    noGoods,
    offerProblem,
    partnerProblem,
    type Building,
    type Good,
    type GoodCounts,
    type HydratedAntiquityPlayerState,
    type TradeOffer
} from '@tabletop/antiquity'
import type { AntiquityGameSession } from './session.svelte.js'
import type { Dealing, Tool } from './stagedSelection.js'

export type Partner = { player: HydratedAntiquityPlayerState; problem?: string }

const NOTHING: Dealing = { give: [], take: [] }

export class MarketDesk {
    constructor(private readonly session: AntiquityGameSession) {}

    building: boolean = $derived.by(() => this.session.canAct(ActionType.Build))
    held: GoodCounts = $derived.by(() => this.session.me?.cities.goods ?? noGoods())
    canTradeWithBank: boolean = $derived.by(() => this.session.canAct(ActionType.TradeWithBank))
    hasMarket: boolean = $derived.by(() => {
        const { me } = this.session
        return me !== undefined && hasMarket(me)
    })
    own: Building | undefined = $derived.by(
        () => this.session.me?.cities.ofType(BuildingType.Market)[0]
    )
    needsMan: boolean = $derived.by(
        () =>
            this.own !== undefined &&
            this.session.city.canMan &&
            this.session.city.needsMan(this.own)
    )
    closed: string | undefined = $derived.by(() => {
        const { own, session } = this
        if (!own) return 'not built'
        if (this.hasMarket) return this.canTradeWithBank ? undefined : 'two goods needed'
        if (!session.me?.cities.isSound(own)) return 'covered by graves'
        return this.needsMan ? undefined : 'no man free'
    })

    dealing: Dealing = $derived.by(() => this.session.chosen('dealing') ?? NOTHING)
    withBank: boolean = $derived.by(() => this.session.tool?.kind === 'market')
    partner: string | undefined = $derived.by(() => {
        const { tool } = this.session
        return tool?.kind === 'offer' ? tool.toId : undefined
    })
    isDealing: boolean = $derived.by(() => this.withBank || this.partner !== undefined)

    partners: Partner[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!me) return []
        return gameState
            .contenders()
            .filter(({ playerId }) => playerId !== me.playerId)
            .map((player) => {
                const problem = partnerProblem(gameState, me, player.playerId)
                if (problem === undefined) return { player }
                const asked = this.myOffers.some(({ toId }) => toId === player.playerId)
                const buried = player.estate.ofType(BuildingType.Market).length > 0
                return {
                    player,
                    problem: asked ? 'not answered yet' : buried ? 'Market has graves' : 'no Market'
                }
            })
    })
    anyone: boolean = $derived.by(
        () =>
            this.canTradeWithBank ||
            this.needsMan ||
            (this.building && this.partners.some(({ problem }) => problem === undefined))
    )

    openBank() {
        this.session.choose('tool', { kind: 'market' })
    }

    // What was chosen for one player is offered to the next instead.
    openOffer(toId: string) {
        const tool: Tool = { kind: 'offer', toId }
        if (this.partner === undefined) this.session.choose('tool', tool)
        else this.session.revise('tool', tool)
    }

    givable(good: Good): number {
        const promised = this.dealing.give.filter((other) => other === good).length
        return this.held[good] - promised
    }

    // Nobody trades a good for the same good, so what is on one side is not to be had on the other.
    canChoose(side: keyof Dealing, good: Good): boolean {
        const { give, take } = this.dealing
        if (side === 'take') return !give.includes(good)
        return !take.includes(good) && this.givable(good) > 0
    }

    give(good: Good) {
        const { dealing } = this
        if (!this.canChoose('give', good)) return
        const give = [...dealing.give, good]
        this.session.push('dealing', {
            ...dealing,
            give: this.withBank ? give.slice(-MARKET_RATE) : give
        })
    }

    take(good: Good) {
        const { dealing } = this
        if (!this.canChoose('take', good)) return
        this.session.push('dealing', {
            ...dealing,
            take: this.withBank ? [good] : [...dealing.take, good]
        })
    }

    remove(side: keyof Dealing, index: number) {
        const { dealing } = this
        this.session.push('dealing', { ...dealing, [side]: dealing[side].toSpliced(index, 1) })
    }

    problem: string | undefined = $derived.by(() => {
        const { me, gameState } = this.session
        const { give, take } = this.dealing
        if (!me) return undefined
        if (this.withBank) {
            return bankProblem(me, give) ?? (take.length === 1 ? undefined : 'Choose what you get')
        }
        if (this.partner === undefined) return undefined
        return offerProblem(gameState, me, {
            toId: this.partner,
            give: countGoods(give),
            take: countGoods(take)
        })
    })

    async commit() {
        const { dealing, session, partner } = this
        if (this.problem !== undefined) return
        if (this.withBank) {
            await session.submit(
                session.createPlayerAction(TradeWithBank, {
                    give: [...dealing.give],
                    take: dealing.take[0]
                })
            )
        } else if (partner !== undefined) {
            await session.submit(
                session.createPlayerAction(OfferTrade, {
                    toId: partner,
                    give: countGoods(dealing.give),
                    take: countGoods(dealing.take)
                })
            )
        }
    }

    offersToMe: TradeOffer[] = $derived.by(() =>
        this.session.gameState.offers.filter(({ toId }) => toId === this.session.me?.playerId)
    )
    myOffers: TradeOffer[] = $derived.by(() =>
        this.session.gameState.offers.filter(({ fromId }) => fromId === this.session.me?.playerId)
    )

    acceptProblem(offer: TradeOffer): string | undefined {
        const { me, gameState } = this.session
        return me && acceptProblem(gameState, me, offer)
    }

    sendsMan(offer: TradeOffer): boolean {
        const { me, gameState } = this.session
        return me !== undefined && marketToMan(gameState, me, offer) !== undefined
    }

    async accept({ id: offerId }: TradeOffer) {
        if (!this.session.canAct(ActionType.AcceptOffer)) return
        await this.session.submit(this.session.createPlayerAction(AcceptOffer, { offerId }))
    }

    async decline({ id: offerId }: TradeOffer) {
        if (!this.session.canAct(ActionType.DeclineOffer)) return
        await this.session.submit(this.session.createPlayerAction(DeclineOffer, { offerId }))
    }

    async withdraw({ id: offerId }: TradeOffer) {
        if (!this.session.canAct(ActionType.WithdrawOffer)) return
        await this.session.submit(this.session.createPlayerAction(WithdrawOffer, { offerId }))
    }

    all: readonly Good[] = GOODS
}
