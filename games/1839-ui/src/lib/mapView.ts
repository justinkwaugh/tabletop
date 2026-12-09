import { assertExists } from '@tabletop/common'
import AMSLogo from './images/logos/AMS.svg'
import HIJSMLogo from './images/logos/HIJSM.svg'
import MSSLogo from './images/logos/MSS.svg'
import NBDSLogo from './images/logos/NBDS.svg'
import NCSLogo from './images/logos/NCS.svg'
import NRSLogo from './images/logos/NRS.svg'
import NWSLogo from './images/logos/NWS.svg'
import ZHESMLogo from './images/logos/ZHESM.svg'
import L1Logo from './images/logos/L1.svg'
import L2Logo from './images/logos/L2.svg'
import L3Logo from './images/logos/L3.svg'
import L4Logo from './images/logos/L4.svg'
import L5Logo from './images/logos/L5.svg'
import L6Logo from './images/logos/L6.svg'
import L7Logo from './images/logos/L7.svg'
import L8Logo from './images/logos/L8.svg'
import NSLogo from './images/logos/NS.svg'
import {
    GovernmentId1839,
    LaantjeId,
    Map1839,
    StubEdges1839,
    TileSet1839,
    TitleRules1839
} from '@tabletop/1839'
import {
    StandardTileLayouts,
    towardTileEdge,
    type MapViewDefinition,
    type TileLayout
} from '@tabletop/18xx-ui'
import { CompanyNames1839 } from './companyPresentation.js'
import { PhaseColors1839 } from './trainPresentation.js'

/** The companies' colors as their certificates and tokens print them. */
export const CompanyColors1839: Readonly<Record<string, string>> = {
    AMS: '#9400d3',
    HIJSM: '#5e2605',
    MSS: '#96c8a2',
    NBDS: '#00bfff',
    NCS: '#e3170d',
    NRS: '#d2b48c',
    NWS: '#ffff31',
    ZHESM: '#00703c',
    L1: '#dcdcdc',
    L2: '#fcf75e',
    L3: '#d70a53',
    L4: '#00fa9a',
    L5: '#ff8c00',
    L6: '#ff66ff',
    L7: '#3366ff',
    L8: '#c3b091',
    [GovernmentId1839]: '#ffffff'
}

const Logos: Readonly<Record<string, string>> = {
    AMS: AMSLogo,
    HIJSM: HIJSMLogo,
    MSS: MSSLogo,
    NBDS: NBDSLogo,
    NCS: NCSLogo,
    NRS: NRSLogo,
    NWS: NWSLogo,
    ZHESM: ZHESMLogo,
    L1: L1Logo,
    L2: L2Logo,
    L3: L3Logo,
    L4: L4Logo,
    L5: L5Logo,
    L6: L6Logo,
    L7: L7Logo,
    L8: L8Logo,
    [GovernmentId1839]: NSLogo
}

function companyInitials(companyId: string): string {
    const names = CompanyNames1839[companyId]
    assertExists(names, `Company ${companyId} has its names`)
    return names.initials
}

// Tile layouts are given before a pointy tile's 30° turn: the two cities or towns of a hex stand
// apart across it, as the board prints them.
const twoCities: TileLayout = {
    nodePositions: { 'city-0': towardTileEdge(1, 19), 'city-1': towardTileEdge(4, 19) },
    labelPosition: { x: 15, y: 26 }
}
const twoTowns: TileLayout = {
    nodePositions: { 'town-0': towardTileEdge(1, 18), 'town-1': towardTileEdge(4, 18) }
}

const twoTownsAcross: TileLayout = {
    nodePositions: { 'town-0': towardTileEdge(0, 18), 'town-1': towardTileEdge(3, 18) }
}
const cityPair = (
    first: [position: number, distance: number],
    second: [position: number, distance: number],
    annotations: Omit<TileLayout, 'nodePositions'> = {}
): TileLayout => ({
    nodePositions: { 'city-0': towardTileEdge(...first), 'city-1': towardTileEdge(...second) },
    ...annotations
})

/** A pair whose cities share one value, printed once, beside the label. */
const tilePair = (
    first: [position: number, distance: number],
    second: [position: number, distance: number],
    label: [position: number, distance: number],
    revenue: [position: number, distance: number],
    annotations: Omit<TileLayout, 'nodePositions'> = {}
): TileLayout =>
    cityPair(first, second, {
        hideRevenue: ['city-1'],
        labelPosition: towardTileEdge(...label),
        revenuePositions: { 'city-0': towardTileEdge(...revenue) },
        ...annotations
    })

/** The two cities of each Amsterdam and OO tile, near the middle of their own track. */
const CityPairLayouts: Readonly<Record<string, TileLayout>> = {
    LOO5: tilePair([4.5, 20], [1.5, 22], [3, 30], [0, 32]),
    LOO6: tilePair([5, 14], [2, 26], [3, 32], [1, 32]),
    LO57: tilePair([4.5, 4], [1.5, 28], [4.5, 36], [0.8, 37]),
    A425: tilePair([1, 20], [4, 20], [2.5, 34], [5.5, 34]),
    LO35: tilePair([3, 22], [0, 22], [1.2, 30], [2.2, 33]),
    LO36: tilePair([1, 15], [4, 15], [2.5, 33], [5.5, 33]),
    LO64: tilePair([2.5, 24], [4.5, 24], [0.1, 29], [1.1, 31]),
    LO65: tilePair([3, 15], [0.5, 24], [5, 28], [3, 37]),
    LO66: tilePair([1.5, 6], [4.5, 26], [1.5, 33], [3.5, 36]),
    LO67: tilePair([3, 20], [1, 22], [4, 28], [2, 35]),
    LO68: tilePair([0, 26], [4, 26], [2, 28], [5, 30]),
    LO212: tilePair([1.5, 22], [4.5, 22], [3, 26], [0, 30]),
    LO214: tilePair([2, 15], [4.5, 24], [0, 28], [2, 37]),
    A61: tilePair([1, 20], [4, 20], [2.5, 34], [5.5, 34]),
    A62: tilePair([1, 20], [4, 20], [2.5, 38], [5.5, 38], {
        slotRowTurns: { 'city-0': 60, 'city-1': 60 }
    }),
    L168: tilePair([0.5, 20], [4.5, 20], [2.5, 37], [5.5, 35]),
    L1168: tilePair([0.5, 20], [4.5, 20], [2.5, 37], [5.5, 35])
}

/** The tiles that print a cost to upgrade them, each big city's below gray (§15.3.2). */
const UpgradeCostLayouts: Readonly<Record<string, TileLayout>> = Object.fromEntries(
    TileSet1839.definitions.flatMap(({ id, printedNumber, face }) =>
        face.upgradeCost === undefined
            ? []
            : [
                  [
                      id,
                      {
                          ...CityPairLayouts[printedNumber],
                          // Out in a corner, as the tiles print it; A62's are by its two-space
                          // cities, so its stands between them, above its value.
                          ...(printedNumber === 'A62'
                              ? { upgradeCostPosition: towardTileEdge(5.5, 25) }
                              : { upgradeCostInCorner: true }),
                          upgradeCostText: {
                              prefix: TitleRules1839.currencySymbol,
                              fontSize: printedNumber === 'A62' ? 8.5 : 11
                          }
                      }
                  ]
              ]
    )
)

const BlackOffboardIds = Map1839.definition.locations.flatMap(({ id, preprintedTile }) =>
    preprintedTile.color === 'black' ? [id] : []
)
const BlackOffboardName = { fontSize: 7, color: '#ffffff' }
/** The black off-boards, told from the gray hexes while their track stays readable. */
const BlackOffboardTint = '#5b5f64'

/** The track the board prints at a big city's edge, which its first tile must connect (§12). */
const stubTrack = (edges: readonly number[]): TileLayout => ({
    printedTrack: edges.map((edge) => ({
        id: `stub-${edge}`,
        from: towardTileEdge(edge, 43.3),
        to: towardTileEdge(edge, 30)
    }))
})

/** The line a barrier draws, as the board's red bars (§12). */
const BarrierWidth = 8

export const MapView1839: MapViewDefinition = {
    map: Map1839,
    tileSet: TileSet1839,
    simpleTokenArt: true,
    // 1839 is new and still being tried with its designer.
    // Below the market on the board; on the map alone along its north-west side.
    watermark: {
        text: 'PROTOTYPE',
        area: { x: 455, y: -185, width: 460, height: 110 },
        // Parallel to the line the left side's north-west corners make (F7's at 260,350, 60° up
        // the coast), out past the off-boards that jut from it, Den Helder and Scheveningen.
        line: { from: { x: 64, y: 434 }, to: { x: 304, y: 18 } }
    },
    boardAreas: {
        market: { x: -135, y: -398, width: 1088, height: 408 },
        depot: { x: -135, y: 28, width: 381, height: 356 }
    },
    stations: Object.fromEntries(
        Object.entries(CompanyColors1839).map(([companyId, color]) => [
            companyId,
            { label: companyInitials(companyId), color, imageUrl: Logos[companyId] }
        ])
    ),
    terrainCostPrefix: TitleRules1839.currencySymbol,
    revenueStageColors: {
        yellow: PhaseColors1839.yellow,
        brown: PhaseColors1839.brown,
        gray: PhaseColors1839.gray
    },
    cityNames: {
        B17: { 'city-0': 'Drachten', 'city-1': 'Surhuisterveen' },
        F19: { 'city-0': 'Rijssen', 'city-1': 'Almelo' },
        G16: { 'city-0': 'Apeldoorn', 'city-1': 'Deventer' },
        G18: { 'city-0': 'Hengelo', 'city-1': 'Enschede' },
        K12: { 'city-0': 'Tilburg', 'city-1': 'Eindhoven' }
    },
    layouts: {
        ...StandardTileLayouts,
        ...Object.fromEntries(
            Object.entries(CityPairLayouts).map(([number, layout]) => [`1839:${number}`, layout])
        ),
        ...UpgradeCostLayouts,
        G10: tilePair([1, 22], [5, 22], [0, 30], [1.7, 34]),
        ...Object.fromEntries(
            Object.entries(StubEdges1839).map(([locationId, edges]) => [
                locationId,
                stubTrack(edges)
            ])
        ),
        B17: { ...twoCities, hideRevenue: ['city-1'] },
        F19: twoCities,
        G16: twoCities,
        G18: twoCities,
        K12: twoCities,
        F7: twoTowns,
        F13: twoTownsAcross,
        H7: twoTowns,
        H11: twoTowns,
        I14: twoTowns,
        C18: twoTowns,
        E18: twoTowns,
        H17: twoTowns
    },
    // Where a city, a label or printed track stands in a water cost's usual place.
    terrainPositions: { G10: { x: 20, y: -8 }, G18: { x: 0, y: -33 }, K8: { x: -15, y: 30 } },
    locationTints: Object.fromEntries(BlackOffboardIds.map((id) => [id, BlackOffboardTint])),
    nameStyles: Object.fromEntries(BlackOffboardIds.map((id) => [id, BlackOffboardName])),
    // The off-boards that print as one area across two hexes.
    joinedEdges: {
        D11: [5],
        E12: [2],
        C20: [5],
        D21: [2],
        J17: [5],
        K18: [2]
    },
    hideLocationNames: ['D11', 'D21', 'J17'],
    // The Ruhrgebied's name and how it pays stand where its two hexes meet, clear of Venlo.
    namePositions: { K18: { x: -24, y: -40 } },
    nameOffsets: { L19: { x: 0, y: 10 } },
    borderWidths: { barrier: BarrierWidth },
    // Het Laantje's block prints as the private-line barbell with its initials (§14.2.2.1.1).
    markerArt: {
        [LaantjeId]: { localLine: true, above: true },
        // It prints how it pays, having no value of its own (§12).
        ruhrgebied: {
            revenueBox: true,
            lines: ['Largest stop /', '2× off-board'],
            at: { x: -5, y: -19 }
        }
    }
}
