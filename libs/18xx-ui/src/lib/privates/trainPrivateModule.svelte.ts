import {
    ExchangeRocket,
    ExchangingRocketState,
    trainsOwnedBy,
    type FinancialState,
    type TrainPrivate,
    type TrainPrivateState
} from '@tabletop/18xx'
import type { ModuleSession } from '../session/moduleSession.js'

/** What a private exchanged for a train needs of a title's session. */
export type TrainPrivateSession = Pick<
    ModuleSession<unknown, unknown>,
    'playerId' | 'interactive' | 'validActionTypes' | 'createPlayerAction' | 'applyAction'
>

/**
 * A private exchanged for a train, as 1880's Rocket of China and 1880 Romania's Electroputere:
 * the exchange its owner may choose, or must make as the phase forces it, and the train a company
 * at its limit gives up to make room. One press sends one action.
 */
export class TrainPrivateModule<S extends TrainPrivateState & FinancialState> {
    constructor(
        private readonly session: TrainPrivateSession,
        /** The title's state, as the session shows it. */
        private readonly state: () => S,
        private readonly trainPrivate: TrainPrivate<S>
    ) {}

    private readonly exchanging = $derived.by(
        () => this.session.interactive && this.session.validActionTypes.includes('ExchangeRocket')
    )
    /** The companies one of which must take the train now, and whether it gives one up. */
    readonly forced = $derived.by(() =>
        this.exchanging && this.state().machineState === ExchangingRocketState
            ? this.trainPrivate.forcedCompanies(this.state())
            : undefined
    )
    /** The company the player may exchange the private for, of their own choice. */
    readonly voluntaryCompany = $derived.by(() => {
        const playerId = this.session.playerId
        return playerId && this.exchanging && !this.forced
            ? this.trainPrivate.exchangeCompany(this.state(), playerId)
            : undefined
    })
    /** The trains the company could give up to make room. */
    discards(companyId: string) {
        return trainsOwnedBy(this.state(), { kind: 'company', companyId })
    }
    async exchange(companyId: string, discardTrainId?: string): Promise<void> {
        await this.session.applyAction(
            this.session.createPlayerAction(ExchangeRocket, {
                companyId,
                ...(discardTrainId ? { discardTrainId } : {})
            })
        )
    }
}
