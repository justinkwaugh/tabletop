import { assertExists } from '@tabletop/common'
import QRLogo from './images/logos/QR.svg'
import COMLogo from './images/logos/COM.svg'
import FTLogo from './images/logos/FT.svg'
import VRLogo from './images/logos/VR.svg'
import SARLogo from './images/logos/SAR.svg'
import WALogo from './images/logos/WA.svg'
import NSWLogo from './images/logos/NSW.svg'
import CARLogo from './images/logos/CAR.svg'
import BOELogo from './images/logos/BOE.svg'
import {
    AliceSpringsIds1848,
    BankOfEnglandId1848,
    Colonies1848,
    KLabel1848,
    Map1848,
    TileSet1848,
    TitleRules1848,
    type Colony1848
} from '@tabletop/1848'
import {
    StandardTileLayouts,
    towardTileEdge,
    type MapViewDefinition,
    type TileLayout
} from '@tabletop/18xx-ui'
import { CompanyNames1848 } from './companyPresentation.js'
import { PhaseColors1848 } from './trainPresentation.js'

/** The companies' colours as the board and charters print them. */
export const CompanyColors1848: Readonly<Record<string, string>> = {
    QR: '#399c42',
    COM: '#cfc5a2',
    FT: '#55c3ec',
    VR: '#ffe600',
    SAR: '#9e2a97',
    WA: '#ee332a',
    NSW: '#ff9027',
    CAR: '#1d1d1b',
    [BankOfEnglandId1848]: '#ece5d3'
}

const Logos: Readonly<Record<string, string>> = {
    QR: QRLogo,
    COM: COMLogo,
    FT: FTLogo,
    VR: VRLogo,
    SAR: SARLogo,
    WA: WALogo,
    NSW: NSWLogo,
    CAR: CARLogo,
    [BankOfEnglandId1848]: BOELogo
}

function companyInitials(companyId: string): string {
    const names = CompanyNames1848[companyId]
    assertExists(names, `Company ${companyId} has its names`)
    return names.initials
}

/**
 * The colonies' grounds as the board prints them: South Australia pale yellow, New South Wales
 * grey-green, Queensland and Victoria tan. Every border between two is a change of gauge (§7.6).
 */
const ColonyGrounds: Readonly<Record<Colony1848['name'], string>> = {
    'South Australia': '#f3ecbf',
    'New South Wales': '#dfe3c4',
    Queensland: '#ecdcae',
    Victoria: '#ecdcae'
}

const ColonyTints: Readonly<Record<string, string>> = Object.fromEntries(
    Colonies1848.flatMap((colony) =>
        colony.locationIds.split(' ').map((locationId) => [locationId, ColonyGrounds[colony.name]])
    )
)

const [AliceSpringsWest, AliceSpringsEast] = AliceSpringsIds1848

// Tile layouts are given before a pointy tile's 30° turn: the two cities or towns of a hex stand
// apart across it, as the board prints them.
const twoCities: TileLayout = {
    nodePositions: { 'city-0': towardTileEdge(1, 19), 'city-1': towardTileEdge(4, 19) },
    labelPosition: { x: 15, y: 26 }
}
const twoTowns: TileLayout = {
    nodePositions: { 'town-0': towardTileEdge(1, 18), 'town-1': towardTileEdge(4, 18) }
}

export const MapView1848: MapViewDefinition = {
    map: Map1848,
    tileSet: TileSet1848,
    boardAreas: {
        market: { x: -40, y: -560, width: 1314, height: 488 },
        depot: { x: 930, y: 300, width: 381, height: 360 },
        panel: { x: 975, y: -40, width: 330, height: 320 }
    },
    stations: Object.fromEntries(
        Object.entries(CompanyColors1848).map(([companyId, color]) => [
            companyId,
            { label: companyInitials(companyId), color, imageUrl: Logos[companyId] }
        ])
    ),
    terrainCostPrefix: TitleRules1848.currencySymbol,
    terrainIcons: { desert: 'cactus', mountain: 'mountain' },
    revenueStageColors: {
        yellow: PhaseColors1848.yellow,
        green: PhaseColors1848.green,
        brown: PhaseColors1848.brown,
        gray: PhaseColors1848.gray
    },
    // Alice Springs prints as one red area across its two hexes, one stop (§10.2).
    joinedEdges: { [AliceSpringsWest]: [4], [AliceSpringsEast]: [1] },
    hideLocationNames: [AliceSpringsEast],
    // The two-town hexes' names are too wide for a single line over the hex's top.
    nameLines: {
        D2: ['Kingoonya &', 'Pimba'],
        G6: ['Albury &', 'Wodonga']
    },
    cityNames: {
        B9: { 'city-0': 'Toowoomba', 'city-1': 'Ipswich' },
        G5: { 'city-0': 'Ballarat', 'city-1': 'Bendigo' },
        F8: { 'city-0': 'Orange', 'city-1': 'Bathurst' }
    },
    layouts: {
        ...StandardTileLayouts,
        B9: twoCities,
        G5: twoCities,
        F8: twoCities,
        // Alice Springs' values print once, on its western hex.
        [AliceSpringsEast]: { hideRevenue: true },
        D2: twoTowns,
        G6: twoTowns,
        C9: twoTowns
    },
    // Orange & Bathurst's mountain cost stands above its cities, leaving the OO the bottom.
    terrainPositions: { F8: { x: 0, y: -33 } },
    locationTints: ColonyTints,
    // The colony borders are breaks of gauge, drawn heavier than a province's line.
    borderWidths: { province: 5 },
    printedUpgradeLabels: [KLabel1848]
}
