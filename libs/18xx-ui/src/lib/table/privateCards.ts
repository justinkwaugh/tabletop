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
        'privatesWithoutValue' | 'privatesWithoutIncome' | 'privateStatus' | 'privateHoldings'
    >
    playerColorValue(playerId: string): string
}
type CardCompany = { id: string; closed?: boolean; revenue?: number }

export type PrivateCard<Company> = {
    company: Company
    /** Who has bought it, where anyone has. */
    held?: Exclude<Owner, { kind: 'bank' }>
    tint?: string
    value?: number
    income?: number
    status?: string
    holdings?: string
}

/** The private companies' cards, closed ones last. An auction's price stands for a lot's value. */
export function privateCards<Company extends CardCompany>(
    session: PrivateCardSession<Company>,
    auctionPrice: (companyId: string) => number | undefined
): PrivateCard<Company>[] {
    return session.privates.companies
        .map((company) =>
            company.closed
                ? { company, value: cardValue(session, company.id, auctionPrice), status: 'Closed' }
                : openCard(session, company, auctionPrice)
        )
        .toSorted((a, b) => Number(!!a.company.closed) - Number(!!b.company.closed))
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
        income: presentation.privatesWithoutIncome ? undefined : company.revenue,
        status:
            presentation.privateStatus?.(gameState, company.id) ??
            (privatePowerUsed(gameState, company.id) ? 'Power used' : undefined),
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
