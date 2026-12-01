import {
    ChooseInvestor,
    MergeInvestor,
    RepayPlayerLoan,
    ReplaceInvestorStation,
    finiteCashOwnedBy,
    playerLoan,
    repayablePlayerLoan,
    type ForeignInvestorState,
    type ForeignInvestors,
    type PlayerLoanState
} from '@tabletop/18xx'
import type { ModuleSession } from '../session/moduleSession.js'

/** What the investor choices need of a title's session: its state and the player's turn. */
export type ForeignInvestorSession = Pick<
    ModuleSession<unknown, unknown>,
    'playerId' | 'interactive' | 'validActionTypes' | 'createPlayerAction' | 'applyAction'
>

/**
 * The player's choices among 1880's and 1880 Romania's foreign investors (1880 §VII, Romania
 * §V.2, §VII.3.7): taking an investor after the auction, settling a merger with its company, and
 * repaying a debt taken to buy a train (1880 §X, Romania §VII.3.9). One press sends one action.
 */
export class ForeignInvestorModule<S extends ForeignInvestorState & PlayerLoanState> {
    constructor(
        private readonly session: ForeignInvestorSession,
        /** The title's state, as the session shows it. */
        private readonly state: () => S,
        private readonly investors: ForeignInvestors<S>
    ) {}

    /** Whether the player may send an action of the type now. */
    private can(type: string): boolean {
        return this.session.interactive && this.session.validActionTypes.includes(type)
    }

    /** The investors the player may take. */
    readonly choices = $derived.by(() =>
        this.can('ChooseInvestor') ? this.investors.unchosenInvestors(this.state()) : []
    )
    async choose(investorId: string): Promise<void> {
        await this.session.applyAction(
            this.session.createPlayerAction(ChooseInvestor, { investorId })
        )
    }

    /** The merger the investor's owner settles. */
    readonly merger = $derived.by(() =>
        this.can('MergeInvestor') ? this.state().investorMerger : undefined
    )
    /** An owner who directs the company also chooses its station; else its director does after. */
    readonly mergerReplaces = $derived.by(() =>
        this.merger
            ? this.investors.ownerDirectsMerger(this.state(), this.merger) &&
              this.investors.mergerReplaces(this.state(), this.merger)
            : false
    )
    /** The merger whose station the company's director chooses. */
    readonly stationChoice = $derived.by(() =>
        this.can('ReplaceInvestorStation') ? this.state().investorMerger : undefined
    )
    /** The merging investor's treasury. */
    readonly treasury = $derived.by(() => {
        const investorId = (this.merger ?? this.stationChoice)?.investorId
        return investorId
            ? finiteCashOwnedBy(this.state(), { kind: 'company', companyId: investorId })
            : 0
    })
    async merge(treasuryTo: 'company' | 'owner', replaceStation: boolean): Promise<void> {
        await this.session.applyAction(
            this.session.createPlayerAction(MergeInvestor, { treasuryTo, replaceStation })
        )
    }
    async replaceStation(replaceStation: boolean): Promise<void> {
        await this.session.applyAction(
            this.session.createPlayerAction(ReplaceInvestorStation, { replaceStation })
        )
    }

    /** The player's debt and the most they may repay of it now. */
    readonly debtRepayment = $derived.by(() => {
        const playerId = this.session.playerId
        if (!playerId || !this.can('RepayPlayerLoan')) return undefined
        return {
            owed: playerLoan(this.state(), playerId),
            most: repayablePlayerLoan(this.state(), playerId)
        }
    })
    async repayDebt(amount: number): Promise<void> {
        await this.session.applyAction(this.session.createPlayerAction(RepayPlayerLoan, { amount }))
    }
}
