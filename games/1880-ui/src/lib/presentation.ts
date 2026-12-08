import {
    BankPoolId1880,
    BcrId,
    ForeignInvestors1880,
    MajorIds1880,
    P2Id,
    P3Id,
    P4Id,
    P5Id,
    P7Id,
    MajorHomes1880,
    Market1880,
    Map1880,
    ReservePoolId1880,
    TitleRules1880,
    communist,
    floatPercent,
    Investors1880,
    requireState1880,
    type HydratedState1880,
    type State1880
} from '@tabletop/1880'
import {
    moneyFormat,
    parSlotChoices,
    permitCompanyPresentation,
    type PhaseNotice,
    type TitlePresentation,
    type UnstartedCompanies
} from '@tabletop/18xx-ui'
import { CompanyNames1880 } from './companyPresentation.js'
import { investorFlag } from './investorFlags.js'
import { operatingOrderList1880 } from './operatingOrder.js'
import { PhaseChart1880 } from './phaseChart.js'
import { PhaseColors1880, TrainColors1880 } from './trainPresentation.js'

const money = moneyFormat(TitleRules1880.currencySymbol)

const PoolNames: Readonly<Record<string, string>> = {
    [BankPoolId1880]: 'Bank',
    [ReservePoolId1880]: 'Reserved'
}

/** Every major starts at its printed home; the BCR only from P6 (§VI, §VIII). */
const Unstarted1880: UnstartedCompanies<State1880> = {
    onOffer: (_state, companyId) => companyId !== BcrId && MajorIds1880.includes(companyId),
    home: (_state, companyId) => ({ locationIds: [MajorHomes1880[companyId]] })
}

/**
 * The privates whose powers serve all their owner's companies (§VI): foreign investors use all
 * but P5's permit and P7's exchange, which are for majors alone.
 */
const Permits1880 = permitCompanyPresentation<HydratedState1880>({
    requireState: requireState1880,
    investors: Investors1880,
    investorNames: Object.fromEntries(
        ForeignInvestors1880.map((investor) => [investor.id, investor.name])
    ),
    investorFlag,
    companyPowerIds: [P2Id, P3Id, P4Id, P5Id, P7Id],
    investorPowerIds: [P2Id, P3Id, P4Id],
    initials: (companyId) => CompanyNames1880[companyId]?.initials ?? companyId,
    money,
    floatPercent
})

/** The Communist Takeover's rules, from the first 4-train to the first 6-train (§XIV; R55, R56). */
const CommunistTakeover: PhaseNotice = {
    label: 'Communist Takeover',
    title: 'Communist Takeover',
    summary:
        'In force from the first 4-train until the first 6-train opens the Shanghai Stock Exchange.',
    rules: [
        'Share prices are frozen: no price moves at all, in share rounds or operating rounds, whether a company pays, withholds, has no train or has shares sold.',
        'A director may not sell shares of their own company. This also applies to emergency sales for a train.',
        'Private companies pay nothing, now and for the rest of the game; their special powers remain.',
        'Foreign investors no longer operate, now and for the rest of the game, but still merge with their company when the networks join.',
        'Majors float with 40% held by the director.'
    ]
}

export const Presentation1880: TitlePresentation<State1880> = {
    money,
    phaseChart: PhaseChart1880,
    trainColors: TrainColors1880,
    phaseColors: PhaseColors1880,
    marketPoolId: BankPoolId1880,
    poolName: (poolId) => PoolNames[poolId] ?? poolId,
    companyNames: CompanyNames1880,
    unstartedCompanies: Unstarted1880,
    privatePurchaseHeading: 'Privates',
    // A major on a bonus space adds ten times the space's bonus to its run (§X).
    runBonusName: 'share price bonus',
    marketZones: [
        { color: 'pink', name: 'Par', description: 'A starting price: ¥100, 90, 80 or 70.' },
        {
            color: 'yellow',
            name: '+5',
            description: 'A company starting its turn here adds ¥50 to its income.',
            marksCompanyValue: true,
            marks: ['+5']
        },
        {
            color: 'orange',
            name: '+10',
            description: 'A company starting its turn here adds ¥100 to its income.',
            marksCompanyValue: true,
            marks: ['+10']
        },
        {
            color: 'peach',
            name: '+15',
            description: 'A company starting its turn here adds ¥150 to its income.',
            marksCompanyValue: true,
            fill: { kind: 'solid', color: '#f3c9a8' },
            marks: ['+15']
        },
        {
            color: 'olive',
            name: '+20',
            description: 'A company starting its turn here adds ¥200 to its income.',
            marksCompanyValue: true,
            fill: { kind: 'solid', color: '#c9c98a' },
            marks: ['+20']
        },
        {
            color: 'green',
            name: '+40',
            description: 'The top of the chart: a company starting its turn here adds ¥400.',
            marksCompanyValue: true,
            marks: ['+40']
        }
    ],
    companyColumns: Permits1880.companyColumns,
    companyFacts: Permits1880.companyFacts,
    // A major's director's certificate is 20, 30 or 40% (§XII), so the mark gives its shares:
    // P2, P3, P4. An investor's owner holds it whole, with a plain P.
    presidentMarkShowsShares: Permits1880.presidentMarkShowsShares,
    // The share a director must hold for a major to float, by phase (§XII).
    gameFacts: Permits1880.gameFacts,
    phaseNotice: (state) => (communist(state) ? CommunistTakeover : undefined),
    // The action panel names companies by their initials, as players call them.
    actionCompanyInitials: true,
    // Privates have no value (§XV).
    privatesWithoutValue: true,
    // P4 takes ¥20 off river hexes for its owner's companies, investors too (§VI), so the map
    // shows the operating company the costs it pays.
    terrainDiscounts(state, companyId): Readonly<Record<string, number>> {
        return Permits1880.directorPowers(requireState1880(state), companyId).includes(P4Id)
            ? { water: 20 }
            : {}
    },
    // A start's par slot is picked from its row of the board's operating order list (§XII).
    startChoiceSpaces(state, choiceId, marketSpaceId) {
        if (choiceId !== 'slot') return undefined
        return parSlotChoices(
            operatingOrderList1880(state),
            Market1880.space(marketSpaceId).price,
            money,
            (companyId) => CompanyNames1880[companyId]?.initials ?? companyId
        )
    },
    // A company's card lists the powers its director's privates give it (§VI).
    companyPowers: Permits1880.companyPowers,
    // A major's card carries the flag of each investor that will join it (§VII).
    companyTokenBadges: Permits1880.companyTokenBadges,
    playerFacts: Permits1880.playerFacts,
    startNotes: (_state, companyId) =>
        Map1880.location(MajorHomes1880[companyId] ?? 'F8').name
            ? [`Home: ${Map1880.location(MajorHomes1880[companyId] ?? 'F8').name}`]
            : []
}
