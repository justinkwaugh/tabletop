import {
    certificateValue,
    controllingOwner,
    privateOwner,
    privatePowerUsed,
    type EighteenXXState,
    type Owner,
    type ValuationRules
} from '@tabletop/18xx'
import type { TitlePresentation } from '../session/titlePresentation.js'

type PrivateCardSession<Company> = {
    gameState: EighteenXXState
    valuationRules: ValuationRules
    privates: { companies: readonly Company[] }
    presentation: Pick<
        TitlePresentation,
        | 'privatesWithoutValue'
        | 'privatesWithoutIncome'
        | 'privateStatus'
        | 'privateIncomeShown'
        | 'privateOffSale'
        | 'privateHoldings'
        | 'privateCardOrder'
    >
    playerColorValue(playerId: string): string
}
type CardCompany = { id: string; closed?: boolean; revenue?: number }

/** The income a private's card prints in the shown position, or its title's word for it. */
export function cardIncome<Company extends CardCompany>(
    presentation: Pick<TitlePresentation, 'privateIncomeShown'>,
    gameState: EighteenXXState,
    company: Company
): number | Company['revenue'] {
    return presentation.privateIncomeShown?.(gameState, company.id) ?? company.revenue
}

export type PrivateCard<Company> = {
    company: Company
    /** Who has bought it, where anyone has. */
    held?: Exclude<Owner, { kind: 'bank' }>
    tint?: string
    value?: number
    income?: number
    status?: string
    /** Why no one can buy it, where no one holds it. */
    offSale?: string
    holdings?: string
}

/**
 * The private companies' cards in the title's order, closed ones last. An auction's price stands
 * for a lot's value.
 */
export function privateCards<Company extends CardCompany>(
    session: PrivateCardSession<Company>,
    auctionPrice: (companyId: string) => number | undefined
): PrivateCard<Company>[] {
    const order = session.presentation.privateCardOrder?.(session.gameState) ?? []
    const place = (id: string) => {
        const index = order.indexOf(id)
        return index < 0 ? order.length : index
    }
    return session.privates.companies
        .map((company) =>
            company.closed
                ? { company, value: cardValue(session, company.id, auctionPrice), status: 'Closed' }
                : openCard(session, company, auctionPrice)
        )
        .toSorted(
            (a, b) =>
                Number(!!a.company.closed) - Number(!!b.company.closed) ||
                place(a.company.id) - place(b.company.id)
        )
}

function openCard<Company extends CardCompany>(
    session: PrivateCardSession<Company>,
    company: Company,
    auctionPrice: (companyId: string) => number | undefined
): PrivateCard<Company> {
    const { gameState, presentation } = session
    const owner = privateOwner(gameState, company.id)
    const held = owner && owner.kind !== 'bank' ? owner : undefined
    const playerId = held && controllingOwner(gameState, company.id)?.playerId
    return {
        company,
        held,
        tint: playerId ? session.playerColorValue(playerId) : undefined,
        value: cardValue(session, company.id, auctionPrice),
        income: presentation.privatesWithoutIncome
            ? undefined
            : cardIncome(presentation, gameState, company),
        status:
            presentation.privateStatus?.(gameState, company.id) ??
            (privatePowerUsed(gameState, company.id) ? 'Power used' : undefined),
        offSale: held ? undefined : presentation.privateOffSale?.(gameState, company.id),
        holdings: presentation.privateHoldings?.(gameState, company.id)
    }
}

function cardValue<Company>(
    { gameState, presentation, valuationRules }: PrivateCardSession<Company>,
    companyId: string,
    auctionPrice: (companyId: string) => number | undefined
): number | undefined {
    const price = auctionPrice(companyId)
    if (price !== undefined || presentation.privatesWithoutValue) return price
    const certificate = gameState.certificates.find(
        (item) => item.kind === 'private' && item.companyId === companyId
    )
    return certificate && (certificateValue(gameState, certificate, valuationRules) || undefined)
}
