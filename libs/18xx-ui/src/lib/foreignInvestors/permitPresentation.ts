import {
    getCompany,
    playerLoan,
    presidentOf,
    privateOwner,
    sameOwner,
    type ForeignInvestors,
    type ForeignInvestorState,
    type PermitCompanyRecords,
    type PlayerLoanState
} from '@tabletop/18xx'
import type { MoneyFormat } from '../presentation/money.js'
import type { TitlePresentation } from '../session/titlePresentation.js'

type State = ForeignInvestorState & PermitCompanyRecords & PlayerLoanState

export interface PermitPresentationOptions<S extends State> {
    requireState(state: object): S
    investors: Pick<ForeignInvestors<S>, 'isInvestor' | 'associatedCompany' | 'rules'>
    investorNames: Readonly<Record<string, string>>
    /** The flag shown on a company's token for each investor that will join it. */
    investorFlag(investorId: string): string
    /** The privates whose powers serve all their owner's companies, and those serving investors. */
    companyPowerIds: readonly string[]
    investorPowerIds: readonly string[]
    initials(companyId: string): string
    money: MoneyFormat
    /** The share a director must hold for a company to float, by phase. */
    floatPercent(phaseId: string): number
}

/**
 * The presentation 1880 (§VI–§VIII, §XII) and 1880 Romania (§II.3, §VI.6, §VII.3.2) share: the
 * company card's permits, capital and joining investor, the director's privates' powers, the
 * investors' flags on their companies' tokens, debts on player cards and the float share.
 */
export function permitCompanyPresentation<S extends State>(
    options: PermitPresentationOptions<S>
): Pick<
    TitlePresentation<S>,
    | 'companyColumns'
    | 'companyFacts'
    | 'presidentMarkShowsShares'
    | 'gameFacts'
    | 'companyPowers'
    | 'companyTokenBadges'
    | 'playerFacts'
> & { directorPowers(state: S, companyId: string): string[] } {
    const { requireState, investors } = options
    const permitsOf = (state: object, companyId: string) => requireState(state).permits[companyId]

    function directorPowers(state: S, companyId: string): string[] {
        const director = presidentOf(state, companyId)
        if (!director) return []
        const powerIds = investors.isInvestor(companyId)
            ? options.investorPowerIds
            : options.companyPowerIds
        return powerIds.filter((privateId) => {
            const owner = privateOwner(state, privateId)
            return (
                !getCompany(state, privateId).closed &&
                owner?.kind === 'player' &&
                sameOwner(owner, director)
            )
        })
    }

    return {
        directorPowers,
        companyColumns: [
            {
                id: 'permits',
                label: 'Permits',
                beforeLastRun: true,
                text: (state, companyId) => permitsOf(state, companyId) ?? ''
            }
        ],
        companyFacts(stateObject, companyId) {
            const state = requireState(stateObject)
            if (investors.isInvestor(companyId)) {
                const joins = investors.associatedCompany(state, companyId)
                return joins ? [{ label: 'Joins', value: options.initials(joins) }] : []
            }
            const company = getCompany(state, companyId)
            const permits = permitsOf(state, companyId)
            if (!company.started || !permits) return []
            // The par slot shows on the board's operating order list.
            return [
                { label: 'Permits', value: [...permits].join(' '), below: true },
                ...(company.floated
                    ? [
                          {
                              label: 'Capital',
                              value: state.fullyCapitalized.includes(companyId) ? 'Full' : 'Half'
                          }
                      ]
                    : [])
            ]
        },
        // A director's certificate is 20, 30 or 40%, so the mark gives its shares; an investor's
        // owner holds it whole, with a plain P.
        presidentMarkShowsShares: (_state, companyId) => !investors.isInvestor(companyId),
        gameFacts: (state) => [
            { label: 'Float', value: `${options.floatPercent(state.phaseId)}%` }
        ],
        companyPowers: {
            heading: 'Powers',
            privateIds: (state, companyId) => directorPowers(requireState(state), companyId)
        },
        companyTokenBadges(stateObject, companyId) {
            if (investors.isInvestor(companyId)) return []
            const state = requireState(stateObject)
            return investors.rules.investors
                .filter(
                    (investor) =>
                        !getCompany(state, investor.id).closed &&
                        investors.associatedCompany(state, investor.id) === companyId
                )
                .map((investor) => ({
                    imageUrl: options.investorFlag(investor.id),
                    description: `The ${options.investorNames[investor.id] ?? investor.id} joins this company`
                }))
        },
        playerFacts(state, playerId) {
            const debt = playerLoan(requireState(state), playerId)
            return debt ? [{ label: 'Debt', value: options.money(debt) }] : []
        }
    }
}
