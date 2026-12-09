import {
    DeclineSoldShares,
    RedeemPoolShares,
    RedeemSoldShares,
    RedeemingSoldSharesState,
    finiteCashOwnedBy,
    getCompany,
    type HydratedEighteenXXState,
    type SoldShareRedemption,
    type SoldShareRedemptionState
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import type { BaseSession } from '../session/moduleSession.js'
import type { AwaitedDecision, DecisionNames } from '../table/awaitedDecision.js'
import { counted } from '../presentation/count.js'
import type { MoneyFormat } from '../presentation/money.js'

type SoldShareState = HydratedEighteenXXState & SoldShareRedemptionState

type SoldShareSession<State extends SoldShareState> = {
    readonly gameState: State
    readonly validActionTypes: readonly string[]
    readonly canChooseAction: boolean
    createPlayerAction: BaseSession['createPlayerAction']
    applyAction: BaseSession['applyAction']
}

/** Directors redeeming shares just sold, or from the pool on their stock turn. */
export class SoldShareActions<State extends SoldShareState> {
    constructor(
        private readonly session: SoldShareSession<State>,
        private readonly redemption: SoldShareRedemption<State>
    ) {}

    /** The sale a director decides on, with what redeeming costs and what declining does. */
    terms(state: State) {
        if (state.machineState !== RedeemingSoldSharesState) return undefined
        const decision = this.redemption.decision(state)
        if (!decision) return undefined
        const { companyId, shares } = decision.sale
        const { market, direction } = this.redemption.rules
        const space = market.companySpace(state.stockMarket, companyId)
        return {
            companyId,
            shares,
            playerId: decision.playerId,
            price: space.price,
            cost: shares * space.price,
            treasury: finiteCashOwnedBy(state, { kind: 'company', companyId }),
            declinedPrice: market.move(space.id, direction, shares).price
        }
    }
    readonly prompt = $derived.by(() => this.terms(this.session.gameState))
    readonly canDecide = $derived.by(
        () =>
            this.session.canChooseAction &&
            this.session.validActionTypes.includes('RedeemSoldShares')
    )
    async decide(redeem: boolean): Promise<void> {
        const { prompt } = this
        assert(this.canDecide && prompt, 'No sold shares await this player')
        const schema = redeem ? RedeemSoldShares : DeclineSoldShares
        await this.session.applyAction(
            this.session.createPlayerAction(schema, { companyId: prompt.companyId })
        )
    }

    /** The companies whose pool shares the acting director may redeem, and how many of each. */
    readonly poolOptions = $derived.by(() => {
        const state = this.session.gameState
        const [playerId] = state.activePlayerIds
        if (!playerId || !this.session.validActionTypes.includes('RedeemPoolShares')) return []
        return state.companies.flatMap(({ id }) => {
            if (getCompany(state, id).kind === 'private') return []
            const most = this.redemption.poolShares(state, playerId, id)
            return most > 0
                ? [
                      {
                          companyId: id,
                          most,
                          price: this.redemption.price(state, id),
                          treasury: finiteCashOwnedBy(state, { kind: 'company', companyId: id })
                      }
                  ]
                : []
        })
    })
    async redeemPool(companyId: string, shares: number): Promise<void> {
        const option = this.poolOptions.find((entry) => entry.companyId === companyId)
        assert(
            this.session.canChooseAction && option && shares <= option.most,
            'These shares cannot be redeemed now'
        )
        await this.session.applyAction(
            this.session.createPlayerAction(RedeemPoolShares, {
                companyId,
                shares,
                expectedPrice: shares * option.price
            })
        )
    }

    awaitedDecision(
        state: State,
        names: DecisionNames & { money: MoneyFormat }
    ): AwaitedDecision | undefined {
        const terms = this.terms(state)
        if (!terms) return undefined
        return {
            title: 'Sold shares',
            companyId: terms.companyId,
            text: `${names.playerName(terms.playerId)} may have ${names.companyName(terms.companyId)} redeem the ${counted(terms.shares, 'share')} sold for ${names.money(terms.cost)}${terms.declinedPrice === terms.price ? '' : `, or let its price drop to ${names.money(terms.declinedPrice)}`}`
        }
    }
}
