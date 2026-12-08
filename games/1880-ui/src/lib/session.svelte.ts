import {
    AssignEngineer,
    Investors1880,
    ClaimWoosongPayment,
    TitleRules1880,
    engineerCompany,
    Rocket1880,
    woosongPayment,
    type HydratedState1880,
    type State1880
} from '@tabletop/1880'
import { assert, assertExists } from '@tabletop/common'
import type { GameSession } from '@tabletop/frontend-components'
import {
    ForeignInvestorModule,
    TrainPrivateModule,
    createEighteenXXSessionClass
} from '@tabletop/18xx-ui'
import { MapView1880 } from './mapView.js'
import { Presentation1880 } from './presentation.js'
import { createRouteWorker } from './routeWorker.js'

const BaseSession: ReturnType<
    typeof createEighteenXXSessionClass<typeof State1880, HydratedState1880>
> = createEighteenXXSessionClass<typeof State1880, HydratedState1880>(
    TitleRules1880,
    MapView1880,
    Presentation1880,
    createRouteWorker
)

export class Session1880 extends BaseSession {
    // P6 comes with the BCR's director's certificate (§VI).
    override privateCompanyTokens = $derived({ P6: this.mapView.stations.BCR })

    readonly canChooseAction = $derived(
        this.isPlayable &&
            this.isMyTurn &&
            !this.isViewingHistory &&
            !this.busy &&
            !this.updatingVisibleState
    )
    private readonly me = $derived(this.canChooseAction ? this.myPlayer?.id : undefined)
    private can(type: string): boolean {
        return this.canChooseAction && this.validActionTypes.includes(type)
    }

    // The foreign investors' choices and a director's debt, the family's (§V.2, §VII.3.7, §VII.3.9).
    readonly investors = new ForeignInvestorModule(
        this.moduleSession,
        () => this.gameState,
        Investors1880
    )
    // The Rocket of China's exchange for a 4-train (§VI).
    readonly rocket = new TrainPrivateModule(this.moduleSession, () => this.gameState, Rocket1880)

    // The privates' powers (§VI).
    readonly woosongPayment = $derived(
        this.can('ClaimWoosongPayment') ? woosongPayment(this.gameState) : undefined
    )
    async claimWoosong(): Promise<void> {
        const amount = this.woosongPayment
        assertExists(amount, 'P0’s payment is open')
        await this.applyAction(this.createPlayerAction(ClaimWoosongPayment, { amount }))
    }
    readonly engineerCompany = $derived(
        this.me && this.can('AssignEngineer') ? engineerCompany(this.gameState, this.me) : undefined
    )
    async assignEngineer(): Promise<void> {
        const companyId = this.engineerCompany
        assertExists(companyId, 'P5 may be assigned')
        await this.applyAction(this.createPlayerAction(AssignEngineer, { companyId }))
    }
}

export function requireSession1880(
    session: GameSession<State1880, HydratedState1880>
): Session1880 {
    assert(session instanceof Session1880, '1880 requires its title session')
    return session
}
