import {
    BankOfEnglandId1848,
    BoeEndLoans1848,
    BoePrices1848,
    CentralAustralianId1848,
    ComHomeIds1848,
    CommonwealthId1848,
    IpoPoolId1848,
    Map1848,
    Market1848,
    MarketPoolId1848,
    MarketZones1848,
    NorthAustralianId,
    OodnadattaId,
    QueenslandId1848,
    ReceivershipsToEnd1848,
    TasmanianRailwaysId,
    TasmaniaTileId1848,
    TitleRules1848,
    TransAustralianId,
    comLaunched,
    debtOwed,
    requireState1848,
    type State1848
} from '@tabletop/1848'
import { getCompany, loansOutstanding } from '@tabletop/18xx'
import { moneyFormat, type TitleFact, type TitlePresentation } from '@tabletop/18xx-ui'
import { bankOfEnglandView } from './bankOfEngland.js'
import { CompanyNames1848 } from './companyPresentation.js'
import { describe1848MapPlacement } from './history.js'
import { PhaseChart1848 } from './phaseChart.js'
import { PhaseColors1848, TrainColors1848 } from './trainPresentation.js'

const money = moneyFormat(TitleRules1848.currencySymbol)

const parPrices = Market1848.spaces
    .filter((space) => space.color === MarketZones1848.par)
    .map((space) => space.price)
const endPrice = Market1848.spaces.find((space) => space.color === MarketZones1848.end)?.price

/** The Bank of England's takings, share price and lending, as its charter shows them (§5.4). */
function boeFacts(state: State1848): TitleFact[] {
    const view = bankOfEnglandView(requireState1848(state))
    return [
        { label: 'Revenue', value: money(view.income) },
        { label: 'Lent', value: `${view.loans}/${BoeEndLoans1848}` }
    ]
}

/** The COM floats like the others but waits to operate for Sydney and Adelaide to be linked (§5.3). */
function commonwealthFacts(state: State1848): TitleFact[] {
    const title = requireState1848(state)
    return getCompany(title, CommonwealthId1848).floated && !comLaunched(title)
        ? [
              {
                  label: 'Waits',
                  value: 'Operates once track links Sydney and Adelaide, or from the first 6',
                  below: true
              }
          ]
        : []
}

export const Presentation1848: TitlePresentation<State1848> = {
    money,
    phaseChart: PhaseChart1848,
    trainColors: TrainColors1848,
    phaseColors: PhaseColors1848,
    marketPoolId: MarketPoolId1848,
    ipoPoolId: IpoPoolId1848,
    companyNames: CompanyNames1848,
    terms: {
        president: 'Director',
        presidency: 'Directorship',
        presidentMark: 'D',
        marketPool: 'Bank Pool'
    },
    openingRound: {
        name: 'Private sale',
        abbreviation: 'Sale',
        inProgress: (state) => state.machineState === 'DescendingSale'
    },
    unstartedCompanies: {
        onOffer: () => true,
        home: (_state, companyId) => ({
            locationIds:
                companyId === CommonwealthId1848
                    ? ComHomeIds1848
                    : Map1848.reservedLocationIds(companyId)
        })
    },
    privatePurchaseHeading: 'Privates from your hand',
    privateTokens: {
        [OodnadattaId]: { terrain: 'cactus' },
        [TasmanianRailwaysId]: { tiles: [{ definitionId: TasmaniaTileId1848, rotation: 0 }] },
        [TransAustralianId]: { companyId: QueenslandId1848 },
        [NorthAustralianId]: { companyId: CentralAustralianId1848 }
    },
    loanTerms: {
        name: 'Loans',
        take: 'Borrow from the BoE',
        repay: 'Repay',
        fixedTerms: true
    },
    // A receivership's compensation the director cannot raise by selling is lent by the bank.
    insolvency: {
        explanation:
            'The director pays the compensation the company could not, selling shares only while keeping every directorship (§5.5.3).',
        choices: {},
        settlement: {
            label: 'Borrow the rest from the bank',
            description:
                'No share can be sold without losing a directorship. The bank lends the rest, without interest; it is repaid from the director’s next income and counts against them at the end (§5.5.3).'
        }
    },
    gameFacts(state) {
        const title = requireState1848(state)
        return [
            {
                label: 'BoE loans',
                value: `${loansOutstanding(title)}/${BoeEndLoans1848}`
            },
            {
                label: 'Receiverships',
                value: `${title.receiverships.length}/${ReceivershipsToEnd1848}`
            }
        ]
    },
    playerFacts(state, playerId) {
        const title = requireState1848(state)
        const owed = debtOwed(title, playerId)
        return owed ? [{ label: 'Owes the bank', value: money(owed) }] : []
    },
    companyFacts(state, companyId) {
        if (companyId === BankOfEnglandId1848) return boeFacts(state)
        if (companyId === CommonwealthId1848) return commonwealthFacts(state)
        return []
    },
    historyMapPlacement: describe1848MapPlacement,
    marketZones: [
        {
            color: MarketZones1848.par,
            name: 'Par',
            description: `A director starts a company at ${parPrices.map(money).join(', ')} (§5.2).`,
            fill: { kind: 'solid', color: '#f3dd8c' }
        },
        {
            color: MarketZones1848.receivership,
            name: 'Receivership',
            description:
                'A company reaching this column goes into receivership: it pays its other shareholders its par for their shares, the Bank of England takes its stations, and it leaves the game (§5.5).',
            fill: { kind: 'solid', color: '#9d968a', ink: '#fffdf6' }
        },
        {
            color: MarketZones1848.end,
            name: 'Game end',
            description: `A company reaching ${money(endPrice ?? 0)} ends the game after the current set of operating rounds (§13.1).`,
            fill: { kind: 'solid', color: '#e59a8f' }
        },
        {
            color: MarketZones1848.bank,
            name: 'Bank of England',
            description: `The Bank of England’s price, ${money(BoePrices1848[0])} rising a space with each loan it lends; the ${BoeEndLoans1848}th loan uncovers ${money(BoePrices1848[BoeEndLoans1848])} and ends the game (§5.6.1, §13.1).`,
            fill: { kind: 'solid', color: '#d8cfb6' }
        }
    ]
}
