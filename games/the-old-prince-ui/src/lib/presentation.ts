import {
    moneyFormat,
    NoParCompanyPricePresentation,
    type TitlePresentation
} from '@tabletop/18xx-ui'
import MerchantsCard from './images/published/privates/merchants-and-co.webp'
import MerchantsThumb from './images/published/privates/merchants-and-co-600.webp'
import VernonRiverCard from './images/published/privates/vernon-river-bridge-company.webp'
import VernonRiverThumb from './images/published/privates/vernon-river-bridge-company-600.webp'
import IceBoatsCard from './images/published/privates/ice-boats.webp'
import IceBoatsThumb from './images/published/privates/ice-boats-600.webp'
import RoyalAgriculturalCard from './images/published/privates/royal-agricultural-society.webp'
import RoyalAgriculturalThumb from './images/published/privates/royal-agricultural-society-600.webp'
import RailcarFerryCard from './images/published/privates/railcar-ferry.webp'
import RailcarFerryThumb from './images/published/privates/railcar-ferry-600.webp'
import ShipbuildingCard from './images/published/privates/shipbuilding.webp'
import ShipbuildingThumb from './images/published/privates/shipbuilding-600.webp'
import HunsletCard from './images/published/privates/hunslet-steam-engine.webp'
import HunsletThumb from './images/published/privates/hunslet-steam-engine-600.webp'
import MainlineCard from './images/published/privates/mainline-concession.webp'
import MainlineThumb from './images/published/privates/mainline-concession-600.webp'
import SchreiberCard from './images/published/privates/schreiber-and-burpee-construction.webp'
import SchreiberThumb from './images/published/privates/schreiber-and-burpee-construction-600.webp'
import ShortlineCard from './images/published/privates/shortline-concession.webp'
import ShortlineThumb from './images/published/privates/shortline-concession-600.webp'
import UnionBankCard from './images/published/privates/union-bank.webp'
import UnionBankThumb from './images/published/privates/union-bank-600.webp'
import KingsMailCard from './images/published/privates/kings-mail.webp'
import KingsMailThumb from './images/published/privates/kings-mail-600.webp'
import CharlottetownShare from './images/published/shares/v2/charlottetown-share.webp'
import CharlottetownShareThumb from './images/published/shares/v2/charlottetown-share-600.webp'
import CharlottetownPresident from './images/published/shares/v2/charlottetown-president.webp'
import CharlottetownPresidentThumb from './images/published/shares/v2/charlottetown-president-600.webp'
import SourisShare from './images/published/shares/v2/souris-share.webp'
import SourisShareThumb from './images/published/shares/v2/souris-share-600.webp'
import SourisPresident from './images/published/shares/v2/souris-president.webp'
import SourisPresidentThumb from './images/published/shares/v2/souris-president-600.webp'
import AlbertonShare from './images/published/shares/v2/alberton-share.webp'
import AlbertonShareThumb from './images/published/shares/v2/alberton-share-600.webp'
import AlbertonPresident from './images/published/shares/v2/alberton-president.webp'
import AlbertonPresidentThumb from './images/published/shares/v2/alberton-president-600.webp'
import MountStewartShare from './images/published/shares/v2/mount-stewart-share.webp'
import MountStewartShareThumb from './images/published/shares/v2/mount-stewart-share-600.webp'
import MountStewartPresident from './images/published/shares/v2/mount-stewart-president.webp'
import MountStewartPresidentThumb from './images/published/shares/v2/mount-stewart-president-600.webp'
import MurrayRiverShare from './images/published/shares/v2/murray-river-share.webp'
import MurrayRiverShareThumb from './images/published/shares/v2/murray-river-share-600.webp'
import MurrayRiverPresident from './images/published/shares/v2/murray-river-president.webp'
import MurrayRiverPresidentThumb from './images/published/shares/v2/murray-river-president-600.webp'
import SummersideShare from './images/published/shares/v2/summerside-share.webp'
import SummersideShareThumb from './images/published/shares/v2/summerside-share-600.webp'
import SummersidePresident from './images/published/shares/v2/summerside-president.webp'
import SummersidePresidentThumb from './images/published/shares/v2/summerside-president-600.webp'
import GeorgetownShare from './images/published/shares/v2/georgetown-share.webp'
import GeorgetownShareThumb from './images/published/shares/v2/georgetown-share-600.webp'
import GeorgetownPresident from './images/published/shares/v2/georgetown-president.webp'
import GeorgetownPresidentThumb from './images/published/shares/v2/georgetown-president-600.webp'
import CornwallShare from './images/published/shares/v2/cornwall-share.webp'
import CornwallShareThumb from './images/published/shares/v2/cornwall-share-600.webp'
import CornwallPresident from './images/published/shares/v2/cornwall-president.webp'
import CornwallPresidentThumb from './images/published/shares/v2/cornwall-president-600.webp'
import StratfordShare from './images/published/shares/v2/stratford-share.webp'
import StratfordShareThumb from './images/published/shares/v2/stratford-share-600.webp'
import StratfordPresident from './images/published/shares/v2/stratford-president.webp'
import StratfordPresidentThumb from './images/published/shares/v2/stratford-president-600.webp'
import MorellShare from './images/published/shares/v2/morell-share.webp'
import MorellShareThumb from './images/published/shares/v2/morell-share-600.webp'
import MorellPresident from './images/published/shares/v2/morell-president.webp'
import MorellPresidentThumb from './images/published/shares/v2/morell-president-600.webp'
import BelfastShare from './images/published/shares/v2/belfast-share.webp'
import BelfastShareThumb from './images/published/shares/v2/belfast-share-600.webp'
import BelfastPresident from './images/published/shares/v2/belfast-president.webp'
import BelfastPresidentThumb from './images/published/shares/v2/belfast-president-600.webp'
import WellingtonShare from './images/published/shares/v2/wellington-share.webp'
import WellingtonShareThumb from './images/published/shares/v2/wellington-share-600.webp'
import WellingtonPresident from './images/published/shares/v2/wellington-president.webp'
import WellingtonPresidentThumb from './images/published/shares/v2/wellington-president-600.webp'
import HunterRiverShare from './images/published/shares/v2/hunter-river-share.webp'
import HunterRiverShareThumb from './images/published/shares/v2/hunter-river-share-600.webp'
import HunterRiverPresident from './images/published/shares/v2/hunter-river-president.webp'
import HunterRiverPresidentThumb from './images/published/shares/v2/hunter-river-president-600.webp'
import Train2H from './images/published/trains/2H.webp'
import Train3H from './images/published/trains/3H.webp'
import Train4H from './images/published/trains/4H.webp'
import Train5H from './images/published/trains/5H.webp'
import Train6H from './images/published/trains/6H.webp'
import Train2Plus from './images/published/trains/2plus.webp'
import Train3Plus from './images/published/trains/3plus.webp'
import Train4Plus from './images/published/trains/4plus.webp'
import Train7 from './images/published/trains/7.webp'
import TrainD from './images/published/trains/D.webp'
import Peir1Card from './images/published/peirs/v2/peir-1-souris.webp'
import Peir1Thumb from './images/published/peirs/v2/peir-1-souris-600.webp'
import Peir2Card from './images/published/peirs/v2/peir-2-alberton.webp'
import Peir2Thumb from './images/published/peirs/v2/peir-2-alberton-600.webp'
import Peir3Card from './images/published/peirs/v2/peir-3-mount-stewart.webp'
import Peir3Thumb from './images/published/peirs/v2/peir-3-mount-stewart-600.webp'
import Peir4Card from './images/published/peirs/v2/peir-4-murray-river.webp'
import Peir4Thumb from './images/published/peirs/v2/peir-4-murray-river-600.webp'
import Peir5Card from './images/published/peirs/v2/peir-5-summerside.webp'
import Peir5Thumb from './images/published/peirs/v2/peir-5-summerside-600.webp'
import Peir6Card from './images/published/peirs/v2/peir-6-georgetown.webp'
import Peir6Thumb from './images/published/peirs/v2/peir-6-georgetown-600.webp'
import Peir7Card from './images/published/peirs/v2/peir-7-charlottetown.webp'
import Peir7Thumb from './images/published/peirs/v2/peir-7-charlottetown-600.webp'
import { isTreasuryPoolId } from '@tabletop/18xx'
import {
    availableTheOldPrinceTranche,
    peirCompanies,
    TheOldPrinceCompanies,
    TheOldPrinceNames,
    TheOldPrinceTitleRules
} from '@tabletop/the-old-prince'
import { TheOldPrinceCompanyNames } from './companyPresentation.js'
import { TheOldPrincePhaseChart } from './phaseChart.js'
import { TheOldPrinceMarketZones, TheOldPrincePublishedMarketZones } from './marketPresentation.js'
import {
    TheOldPrinceTrainColors,
    TheOldPrincePublishedTrainColors,
    TheOldPrincePublishedPhaseColors
} from './trainPresentation.js'

export const TheOldPrincePresentation: TitlePresentation = {
    layChargeName: 'second tile',
    money: moneyFormat(TheOldPrinceTitleRules.currencySymbol),
    phaseChart: TheOldPrincePhaseChart,
    trainColors: TheOldPrinceTrainColors,
    phaseColors: TheOldPrinceTrainColors,
    marketPoolId: 'market',
    marketZones: TheOldPrinceMarketZones,
    hideMarketLegend: true,
    exchangePoolId: 'reserved',
    companyNames: TheOldPrinceCompanyNames,
    companyPricePresentation: NoParCompanyPricePresentation,
    startOnOffer: (state, companyId) => {
        const peir = peirCompanies(state).find((item) => item.companyId === companyId)
        return (
            !!availableTheOldPrinceTranche(state) &&
            state.certificates.some(
                (certificate) =>
                    certificate.id === peir?.peirCertificateId &&
                    certificate.owner.kind === 'player'
            )
        )
    },
    numberedShareNames: {
        PEIR: Object.fromEntries(
            TheOldPrinceCompanies.map((company) => [company.number, company.name])
        )
    },
    includedCompanyIds: ['PEIR'],
    mapFocusExcludedCompanyIds: ['PEIR'],
    portfolioCompanyIds: ['UB'],
    includedPortfolioCompanyIds: ['UB'],
    // The printed Union Bank card cannot name the railway drawn for it at setup.
    publishedCardPlates: ['UB'],
    poolName: (poolId) =>
        poolId === 'reserved'
            ? 'Exchange'
            : isTreasuryPoolId(poolId)
              ? 'Treasury'
              : TheOldPrinceNames.pool(poolId),
    privatePurchaseLabel: 'Buy Hunslet',
    privatePurchaseEmpty: 'You don’t own the Hunslet',
    // Second-variant share and president certificates for the seven charters and six branches.
    publishedShareImages: {
        C: { share: CharlottetownShare, president: CharlottetownPresident },
        // Scenario fixtures name the mainline Charlottetown company ML.
        ML: { share: CharlottetownShare, president: CharlottetownPresident },
        So: { share: SourisShare, president: SourisPresident },
        A: { share: AlbertonShare, president: AlbertonPresident },
        MS: { share: MountStewartShare, president: MountStewartPresident },
        MR: { share: MurrayRiverShare, president: MurrayRiverPresident },
        S: { share: SummersideShare, president: SummersidePresident },
        Gt: { share: GeorgetownShare, president: GeorgetownPresident },
        'branch:CB': { share: CornwallShare, president: CornwallPresident },
        'branch:SB': { share: StratfordShare, president: StratfordPresident },
        'branch:MB': { share: MorellShare, president: MorellPresident },
        'branch:BB': { share: BelfastShare, president: BelfastPresident },
        'branch:WB': { share: WellingtonShare, president: WellingtonPresident },
        'branch:HRB': { share: HunterRiverShare, president: HunterRiverPresident }
    },
    publishedShareThumbnails: {
        C: { share: CharlottetownShareThumb, president: CharlottetownPresidentThumb },
        ML: { share: CharlottetownShareThumb, president: CharlottetownPresidentThumb },
        So: { share: SourisShareThumb, president: SourisPresidentThumb },
        A: { share: AlbertonShareThumb, president: AlbertonPresidentThumb },
        MS: { share: MountStewartShareThumb, president: MountStewartPresidentThumb },
        MR: { share: MurrayRiverShareThumb, president: MurrayRiverPresidentThumb },
        S: { share: SummersideShareThumb, president: SummersidePresidentThumb },
        Gt: { share: GeorgetownShareThumb, president: GeorgetownPresidentThumb },
        'branch:CB': { share: CornwallShareThumb, president: CornwallPresidentThumb },
        'branch:SB': { share: StratfordShareThumb, president: StratfordPresidentThumb },
        'branch:MB': { share: MorellShareThumb, president: MorellPresidentThumb },
        'branch:BB': { share: BelfastShareThumb, president: BelfastPresidentThumb },
        'branch:WB': { share: WellingtonShareThumb, president: WellingtonPresidentThumb },
        'branch:HRB': { share: HunterRiverShareThumb, president: HunterRiverPresidentThumb }
    },
    publishedTrainImages: {
        '2H': Train2H,
        '3H': Train3H,
        '4H': Train4H,
        '5H': Train5H,
        '6H': Train6H,
        '2+': Train2Plus,
        '3+': Train3Plus,
        '4+': Train4Plus,
        '7': Train7,
        D: TrainD
    },
    publishedTrainColors: TheOldPrincePublishedTrainColors,
    publishedPhaseColors: TheOldPrincePublishedPhaseColors,
    publishedMarketZones: TheOldPrincePublishedMarketZones,
    // Published presentation: Boda Games private cards and the second-variant PEIR certificates.
    publishedCardImages: {
        MC: MerchantsCard,
        VR: VernonRiverCard,
        IB: IceBoatsCard,
        RA: RoyalAgriculturalCard,
        RF: RailcarFerryCard,
        SB: ShipbuildingCard,
        HS: HunsletCard,
        MLC: MainlineCard,
        SBC: SchreiberCard,
        SLC: ShortlineCard,
        UB: UnionBankCard,
        KM: KingsMailCard,
        'PEIR:share:1': Peir1Card,
        'PEIR:share:2': Peir2Card,
        'PEIR:share:3': Peir3Card,
        'PEIR:share:4': Peir4Card,
        'PEIR:share:5': Peir5Card,
        'PEIR:share:6': Peir6Card,
        'PEIR:share:7': Peir7Card
    },
    publishedCardThumbnails: {
        MC: MerchantsThumb,
        VR: VernonRiverThumb,
        IB: IceBoatsThumb,
        RA: RoyalAgriculturalThumb,
        RF: RailcarFerryThumb,
        SB: ShipbuildingThumb,
        HS: HunsletThumb,
        MLC: MainlineThumb,
        SBC: SchreiberThumb,
        SLC: ShortlineThumb,
        UB: UnionBankThumb,
        KM: KingsMailThumb,
        'PEIR:share:1': Peir1Thumb,
        'PEIR:share:2': Peir2Thumb,
        'PEIR:share:3': Peir3Thumb,
        'PEIR:share:4': Peir4Thumb,
        'PEIR:share:5': Peir5Thumb,
        'PEIR:share:6': Peir6Thumb,
        'PEIR:share:7': Peir7Thumb
    }
}
