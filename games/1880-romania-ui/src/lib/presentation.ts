import {
    BankPoolIdRomania,
    ForeignInvestorsRomania,
    InvestorsRomania,
    MajorHomesRomania,
    AmiraPoolIdRomania,
    MapRomania,
    MarketRomania,
    P2Id,
    P3Id,
    P4Id,
    ReservePoolIdRomania,
    TitleRulesRomania,
    TrId,
    communist,
    floatPercent,
    requireStateRomania,
    setupRomania,
    terrainDiscountsRomania,
    type HydratedStateRomania,
    type StateRomania
} from '@tabletop/1880-romania'
import {
    moneyFormat,
    parSlotChoices,
    permitCompanyPresentation,
    type PhaseNotice,
    type TitlePresentation,
    type UnstartedCompanies
} from '@tabletop/18xx-ui'
import { CompanyNamesRomania } from './companyPresentation.js'
import { investorFlag } from './investorFlags.js'
import { operatingOrderListRomania } from './operatingOrder.js'
import { PhaseChartRomania } from './phaseChart.js'
import { PhaseColorsRomania, TrainColorsRomania } from './trainPresentation.js'

const money = moneyFormat(TitleRulesRomania.currencySymbol)

const PoolNames: Readonly<Record<string, string>> = {
    [BankPoolIdRomania]: 'Bank',
    [ReservePoolIdRomania]: 'Reserved',
    [AmiraPoolIdRomania]: 'Amira'
}

/**
 * Every company of the game's board starts at its printed home; the TR only from P8 (§II.3.1,
 * §XI).
 */
const UnstartedRomania: UnstartedCompanies<StateRomania> = {
    onOffer: (state, companyId) =>
        companyId !== TrId && setupRomania(requireStateRomania(state)).majorIds.includes(companyId),
    home: (_state, companyId) => ({ locationIds: [MajorHomesRomania[companyId]] })
}

const initials = (companyId: string) => CompanyNamesRomania[companyId]?.initials ?? companyId

/**
 * The privates whose powers serve all their owner's companies, foreign investors included
 * (§II.3.1): P2's border crossing, P3's mountain discount and P4's port token.
 */
const PermitsRomania = permitCompanyPresentation<HydratedStateRomania>({
    requireState: requireStateRomania,
    investors: InvestorsRomania,
    investorNames: Object.fromEntries(
        ForeignInvestorsRomania.map((investor) => [investor.id, investor.name])
    ),
    investorFlag,
    companyPowerIds: [P2Id, P3Id, P4Id],
    investorPowerIds: [P2Id, P3Id, P4Id],
    initials,
    money,
    floatPercent
})

/** The Communist phase's rules, from the first 3+3-train to the first 4+4-train (§VIII.4). */
const CommunistPhase: PhaseNotice = {
    label: 'Communist phase',
    title: 'Communist phase',
    summary: 'In force from the first 3+3-train until the first 4+4-train.',
    rules: [
        'Share prices are frozen: no price moves at all, in stock rounds or operating rounds. The Ł5 fee for each share sold still applies.',
        'A director may not sell shares of their own company. This also applies to emergency sales for a train.',
        'Private companies pay nothing, now and for the rest of the game; their special powers remain.',
        'Foreign investors no longer build or run trains, but still merge with their company when the networks join.'
    ]
}

export const PresentationRomania: TitlePresentation<StateRomania> = {
    money,
    phaseChart: PhaseChartRomania,
    trainColors: TrainColorsRomania,
    phaseColors: PhaseColorsRomania,
    marketPoolId: BankPoolIdRomania,
    poolName: (poolId) => PoolNames[poolId] ?? poolId,
    companyNames: CompanyNamesRomania,
    unstartedCompanies: UnstartedRomania,
    privatePurchaseHeading: 'Privates',
    // A company on a bonus space adds ten times the space's bonus to its run (rules supplement
    // §VII.3.6.1).
    runBonusName: 'share price bonus',
    marketZones: [
        { color: 'pink', name: 'Par', description: 'A starting price: Ł100, 90, 80 or 70.' },
        {
            color: 'yellow',
            name: '+5',
            description: 'A company starting its turn here adds Ł50 to its income.',
            marksCompanyValue: true,
            marks: ['+5']
        },
        {
            color: 'orange',
            name: '+10',
            description: 'A company starting its turn here adds Ł100 to its income.',
            marksCompanyValue: true,
            marks: ['+10']
        },
        {
            color: 'peach',
            name: '+15',
            description: 'A company starting its turn here adds Ł150 to its income.',
            marksCompanyValue: true,
            fill: { kind: 'solid', color: '#f3c9a8' },
            marks: ['+15']
        },
        {
            color: 'olive',
            name: '+20',
            description: 'A company starting its turn here adds Ł200 to its income.',
            marksCompanyValue: true,
            fill: { kind: 'solid', color: '#c9c98a' },
            marks: ['+20']
        },
        {
            color: 'green',
            name: '+40',
            description: 'The top of the chart: a company starting its turn here adds Ł400.',
            marksCompanyValue: true,
            marks: ['+40']
        }
    ],
    companyColumns: PermitsRomania.companyColumns,
    companyFacts: PermitsRomania.companyFacts,
    presidentMarkShowsShares: PermitsRomania.presidentMarkShowsShares,
    gameFacts: PermitsRomania.gameFacts,
    phaseNotice: (state) => (communist(state) ? CommunistPhase : undefined),
    actionCompanyInitials: true,
    // Privates have no value at the end (§IX.2).
    privatesWithoutValue: true,
    // The map shows the operating company the terrain it pays: less with P3 or as the TR, none
    // for Amira's companies (§II.3.1, §XI.3).
    terrainDiscounts: (state, companyId) =>
        terrainDiscountsRomania(requireStateRomania(state), companyId),
    // A start's par slot is picked from its row of the board's round track (§VI.6).
    startChoiceSpaces(state, choiceId, marketSpaceId) {
        if (choiceId !== 'slot') return undefined
        return parSlotChoices(
            operatingOrderListRomania(state),
            MarketRomania.space(marketSpaceId).price,
            money,
            initials
        )
    },
    companyPowers: PermitsRomania.companyPowers,
    companyTokenBadges: PermitsRomania.companyTokenBadges,
    playerFacts: PermitsRomania.playerFacts,
    startNotes: (_state, companyId) => {
        const home = MajorHomesRomania[companyId]
        const name = home ? MapRomania.location(home).name : undefined
        return name ? [`Home: ${name}`] : []
    }
}
