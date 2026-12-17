import {
    BankPoolId1839,
    Homes1839,
    IpoPoolId1839,
    BeijnesId,
    BorsigId,
    CreditMobilierId,
    DiepenbrockId,
    HandelsvereenigingCharge,
    HandelsvereenigingId,
    KabinetId,
    KoninklijkeFabriekId,
    LaantjeId,
    OutshoornId,
    PincoffsId,
    RoosendaalId,
    StorkId,
    VoomberghId,
    Market1839,
    MarketZones1839,
    NrsSecondHomes1839,
    TitleRules1839,
    diepenbrockTrainOwner,
    fabriekRevenue,
    isLocal,
    marketRow,
    rTrainYetToRun,
    requireState1839,
    reservedHomeIds,
    type State1839
} from '@tabletop/1839'
import { getCompany, isBankrupt, isObsoleteTrain, placeReference } from '@tabletop/18xx'
import {
    moneyFormat,
    type MarketZone,
    type TitleFact,
    type TitlePresentation
} from '@tabletop/18xx-ui'
import { CompanyNames1839 } from './companyPresentation.js'
import { describe1839MapPlacement } from './history.js'
import { PhaseChart1839 } from './phaseChart.js'
import { PhaseColors1839, TrainColors1839 } from './trainPresentation.js'

export const money1839 = moneyFormat(TitleRules1839.currencySymbol)

const pricesIn = (color: string) =>
    Market1839.spaces.filter((space) => space.color === color).map((space) => space.price)
const parText = (color: string) => pricesIn(color).map(money1839).join(', ')

function parZone(color: string, name: string, closes: string, fill: string): MarketZone {
    return {
        color,
        name,
        description: `Majors par at ${parText(color)}${closes} (§13.1).`,
        fill: { kind: 'solid', color: fill }
    }
}

/** Each private's colour as its card prints it, yellow through blue and brown to red (§4). */
const PrivateColors1839: Readonly<Record<string, string>> = {
    [PincoffsId]: '#fefe98',
    [BeijnesId]: '#fefe66',
    [LaantjeId]: '#cbfecb',
    [RoosendaalId]: '#98fe98',
    [KabinetId]: '#cbe4fe',
    [DiepenbrockId]: '#98cbfe',
    [CreditMobilierId]: '#66b1fe',
    [KoninklijkeFabriekId]: '#3398fe',
    [StorkId]: '#0080fe',
    [OutshoornId]: '#fecb98',
    [BorsigId]: '#fecb98',
    [VoomberghId]: '#feb166',
    [HandelsvereenigingId]: '#fe9898'
}

function privateStatus(state: State1839, privateId: string): string | undefined {
    const title = requireState1839(state)
    if (getCompany(title, privateId).closed) return undefined
    return privateId === KoninklijkeFabriekId
        ? `Next pays ${money1839(fabriekRevenue(title))}`
        : undefined
}

/**
 * The stock round a director who nationalized may start no company in (§14.3.4.1): the next one
 * while the operating rounds go on, then this one.
 */
function startBanRound(state: State1839, playerId: string): 'this' | 'next' | undefined {
    if (!state.nationalizerIds.includes(playerId) || isBankrupt(state, playerId)) return undefined
    return state.stockRound.completed ? 'next' : 'this'
}

export const Presentation1839: TitlePresentation<State1839> = {
    money: money1839,
    phaseChart: PhaseChart1839,
    trainColors: TrainColors1839,
    phaseColors: PhaseColors1839,
    marketPoolId: BankPoolId1839,
    ipoPoolId: IpoPoolId1839,
    companyNames: CompanyNames1839,
    terms: {
        president: 'Director',
        presidency: 'Directorship',
        presidentMark: 'D',
        marketPool: 'Bank Pool'
    },
    openingRound: {
        name: 'Private auction',
        abbreviation: 'Auction',
        inProgress: (state) => state.machineState === 'DescendingSale'
    },
    unstartedCompanies: {
        onOffer: (state, companyId) => !getCompany(state, companyId).closed,
        home: (_state, companyId) =>
            isLocal(companyId)
                ? 'chosen'
                : {
                      locationIds: [
                          ...Homes1839[companyId],
                          ...(companyId === 'NRS' ? NrsSecondHomes1839 : [])
                      ]
                  }
    },
    // The rules suggest turning an R train sideways until it has run a route, since one that
    // has not outlasts its rusting until it does (§16.3.2.5).
    // A rusted one is already marked obsolete, which says it goes after that run.
    trainBadgeMark: (state, train) =>
        rTrainYetToRun(requireState1839(state), train)
            ? {
                  label: 'not yet run',
                  description: isObsoleteTrain(train)
                      ? 'Not yet run'
                      : 'Not yet run: if it rusts first, it stays until it has run a route'
              }
            : undefined,
    privatePurchaseHeading: 'Privates from players',
    privateStatus,
    // Its owner pays the bank ƒ100 at the start of each operating round (§14.2.3.4.1).
    privateIncomeShown: (_state, privateId) =>
        privateId === HandelsvereenigingId ? -HandelsvereenigingCharge : undefined,
    privateColors: PrivateColors1839,
    privateLegendInTitleOrder: true,
    // Not in the auction: Crédit Mobilier becomes it (§14.2.3.2.3).
    privateOffSale: (_state, privateId) =>
        privateId === HandelsvereenigingId ? 'From Crédit Mobilier in dark brown' : undefined,
    playerFacts(state, playerId): TitleFact[] {
        const title = requireState1839(state)
        const facts: TitleFact[] = []
        if (diepenbrockTrainOwner(title) === playerId)
            facts.push({ label: 'Train to give', value: '', trains: [{ definitionId: 'R4' }] })
        const round = startBanRound(title, playerId)
        if (round)
            facts.push({
                label: 'Nationalized',
                value: `no starts ${round} SR`,
                below: true
            })
        return facts
    },
    playerTags(state, playerId) {
        const round = startBanRound(requireState1839(state), playerId)
        return round
            ? [
                  {
                      label: 'No start',
                      description: `Nationalized a company, so cannot start one ${round} stock round.`
                  }
              ]
            : []
    },
    playerLeftStatus: (state, playerId) =>
        requireState1839(state).concededPlayerIds?.includes(playerId) ? 'Conceded' : undefined,
    companyFacts(state, companyId): TitleFact[] {
        const title = requireState1839(state)
        const company = title.companies.find(({ id }) => id === companyId)
        if (!company?.started || company.operated || company.closed || !isLocal(companyId))
            return []
        const homes = reservedHomeIds(title, companyId)
        return homes.length
            ? [
                  {
                      label: 'Homes',
                      value: homes.map((id) => placeReference(id)).join(' and '),
                      below: true
                  }
              ]
            : []
    },
    historyMapPlacement: describe1839MapPlacement,
    marketCell: { width: 36, height: 104 },
    marketSections: [
        { row: marketRow('major'), name: 'Majors' },
        { row: marketRow('local'), name: 'Locals' }
    ],
    marketZones: [
        parZone(MarketZones1839.parBrown, 'Par', '', '#d3b294'),
        parZone(MarketZones1839.parBlue, 'Par to blue', ' until light brown', '#a5d4ee'),
        parZone(MarketZones1839.parYellow, 'Par to green', ' before blue', '#f0e58c'),
        {
            color: MarketZones1839.parLocal,
            name: 'Local par',
            description: `Locals par at ${parText(MarketZones1839.parLocal)} (§13.1).`,
            fill: { kind: 'solid', color: '#f3dd8c' }
        },
        {
            color: MarketZones1839.end,
            name: 'Game end',
            description: `A price of ${parText(MarketZones1839.end)} ends the game: at once at the end of a stock round, or after the operating round (§10.1).`,
            fill: { kind: 'solid', color: '#e59a8f' }
        }
    ]
}
