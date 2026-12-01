import {
    AssignTender,
    CloseBanater,
    Electroputere,
    ForeignInvestorsRomania,
    ExchangeMalaxa,
    InvestorsRomania,
    MalaxaPermits,
    TitleRulesRomania,
    amiraDeciders,
    banaterRecipients,
    isAmiraCompany,
    malaxaCompanies,
    tenderCompanies,
    type HydratedStateRomania,
    type StateRomania
} from '@tabletop/1880-romania'
import { ReceivershipDecidedSteps, nextOperatingCompany } from '@tabletop/18xx'
import {
    ForeignInvestorModule,
    TrainPrivateModule,
    createEighteenXXSessionClass,
    type TitlePrivatePower
} from '@tabletop/18xx-ui'
import { assert } from '@tabletop/common'
import type { GameSession } from '@tabletop/frontend-components'
import { MapViewRomania } from './mapView.js'
import { PresentationRomania } from './presentation.js'
import { createRouteWorker } from './routeWorker.js'

const BaseSession: ReturnType<
    typeof createEighteenXXSessionClass<typeof StateRomania, HydratedStateRomania>
> = createEighteenXXSessionClass<typeof StateRomania, HydratedStateRomania>(
    TitleRulesRomania,
    MapViewRomania,
    PresentationRomania,
    createRouteWorker
)

export class SessionRomania extends BaseSession {
    // P8 comes with the TR's director's certificate (§II.3.1).
    override privateCompanyTokens = $derived({ P8: this.mapView.stations.TR })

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
        InvestorsRomania
    )
    // Electroputere's exchange for a 3+3-train (§II.3.1 P7).
    readonly electroputere = new TrainPrivateModule(
        this.moduleSession,
        () => this.gameState,
        Electroputere
    )

    /** Each investor's home where the game's board prints it: F1's on the Regatul's Vienna (§XI). */
    readonly investorHomes = $derived(
        ForeignInvestorsRomania.map((investor) => ({
            ...investor,
            home:
                this.gameState.stationReservations.find(
                    (reservation) => reservation.companyId === investor.id
                )?.locationId ?? investor.home
        }))
    )
    /** The step the player decides for one of Amira's companies, and who decides the rest (§XI.3). */
    readonly amiraStep = $derived.by(() => {
        const state = this.gameState
        const companyId = nextOperatingCompany(state)
        const step = ReceivershipDecidedSteps.find((decided) => decided === state.machineState)
        if (!companyId || !step || !isAmiraCompany(state, companyId) || !this.isMyTurn)
            return undefined
        const { track, station } = amiraDeciders(state, companyId)
        return {
            companyName: this.companyName(companyId),
            track: this.getPlayerName(track),
            station: this.getPlayerName(station),
            step
        }
    })

    // The privates' powers used in their owner's turns (§II.3.1).
    readonly banaterRecipients = $derived(
        this.me && this.can('CloseBanater') ? banaterRecipients(this.gameState, this.me) : []
    )
    async closeBanater(recipientId: string): Promise<void> {
        await this.applyAction(this.createPlayerAction(CloseBanater, { recipientId }))
    }
    readonly tenderCompanies = $derived(
        this.me && this.can('AssignTender') ? tenderCompanies(this.gameState, this.me) : []
    )
    async assignTender(companyId: string): Promise<void> {
        await this.applyAction(this.createPlayerAction(AssignTender, { companyId }))
    }
    readonly malaxaCompanies = $derived(
        this.me && this.can('ExchangeMalaxa') ? malaxaCompanies(this.gameState, this.me) : []
    )
    async exchangeMalaxa(companyId: string, permits: 'AB' | 'BC' | 'CD'): Promise<void> {
        await this.applyAction(this.createPlayerAction(ExchangeMalaxa, { companyId, permits }))
    }

    /**
     * P1's closure, P5's tender and P6's permit, offered under Use privates and on their cards,
     * one option for each choice the power allows (§II.3.1).
     */
    protected override get titlePrivatePowers(): readonly TitlePrivatePower[] {
        const playerId = this.myPlayer?.id
        if (!playerId) return []
        const name = (companyId: string) => this.actionCompanyName(companyId)
        return [
            ...this.banaterRecipients.map((recipientId): TitlePrivatePower => {
                const label =
                    recipientId === playerId ? 'Ł20 to you' : `Ł40 to ${name(recipientId)}`
                return {
                    kind: 'confirm',
                    privateCompanyId: 'P1',
                    playerId,
                    option: { id: recipientId, label },
                    label: `Close: ${label}`,
                    prompt: `Close the Banater Montanbahn for ${label}?`,
                    confirmLabel: 'Close P1',
                    run: () => this.closeBanater(recipientId)
                }
            }),
            ...this.tenderCompanies.map((companyId): TitlePrivatePower => ({
                kind: 'confirm',
                privateCompanyId: 'P5',
                playerId,
                option: { id: companyId, label: name(companyId) },
                label: `Tender to ${name(companyId)}`,
                prompt: `Give REMAR’s +1 tender to ${name(companyId)} for the rest of the game?`,
                confirmLabel: 'Give the tender',
                run: () => this.assignTender(companyId)
            })),
            ...this.malaxaCompanies.flatMap((companyId) =>
                MalaxaPermits.map((permits): TitlePrivatePower => ({
                    kind: 'confirm',
                    privateCompanyId: 'P6',
                    playerId,
                    option: {
                        id: `${companyId}:${permits}`,
                        label: `${name(companyId)} ${permits}`
                    },
                    label: `${permits} rights to ${name(companyId)}`,
                    prompt: `Exchange Malaxa for building rights in phases ${[...permits].join(' and ')} for ${name(companyId)}?`,
                    confirmLabel: 'Exchange Malaxa',
                    run: () => this.exchangeMalaxa(companyId, permits)
                }))
            )
        ]
    }
}

export function requireSessionRomania(
    session: GameSession<StateRomania, HydratedStateRomania>
): SessionRomania {
    assert(session instanceof SessionRomania, '1880 Romania requires its title session')
    return session
}
