import { assertExists } from '@tabletop/common'

export enum CampaignKind {
    Billboard = 'billboard',
    Mailbox = 'mailbox',
    Airplane = 'airplane',
    Radio = 'radio',
    GourmetGuide = 'gourmet-guide',
    GiantBillboard = 'giant-billboard'
}

// From the least to the most senior kind: a marketeer may place their own kind or any before it.
export const CAMPAIGN_KINDS: readonly CampaignKind[] = [
    CampaignKind.Billboard,
    CampaignKind.Mailbox,
    CampaignKind.Airplane,
    CampaignKind.Radio
]

export function kindsUpTo(kind: CampaignKind): CampaignKind[] {
    return CAMPAIGN_KINDS.slice(0, CAMPAIGN_KINDS.indexOf(kind) + 1)
}

// A gourmet guide lies beside the map and a giant billboard beside the rural area.
export function liesOffTheMap(kind: CampaignKind): boolean {
    return kind === CampaignKind.GourmetGuide || kind === CampaignKind.GiantBillboard
}

export type CampaignTile = {
    // The number printed on the tile, which is also the order campaigns run in.
    number: number
    kind: CampaignKind
    // Squares the tile covers on the map; for an airplane, the rows or columns it flies over.
    width: number
    height: number
}

function tile(number: number, kind: CampaignKind, width: number, height: number): CampaignTile {
    return { number, kind, width, height }
}

export const CAMPAIGN_TILES: readonly CampaignTile[] = [
    tile(1, CampaignKind.Radio, 1, 1),
    tile(2, CampaignKind.Radio, 1, 1),
    tile(3, CampaignKind.Radio, 1, 1),
    tile(4, CampaignKind.Airplane, 1, 1),
    tile(5, CampaignKind.Airplane, 3, 1),
    tile(6, CampaignKind.Airplane, 5, 1),
    tile(7, CampaignKind.Mailbox, 2, 2),
    tile(8, CampaignKind.Mailbox, 2, 2),
    tile(9, CampaignKind.Mailbox, 1, 1),
    tile(10, CampaignKind.Mailbox, 1, 1),
    tile(11, CampaignKind.Billboard, 3, 2),
    tile(12, CampaignKind.Billboard, 2, 2),
    tile(13, CampaignKind.Billboard, 3, 1),
    tile(14, CampaignKind.Billboard, 2, 1),
    tile(15, CampaignKind.Billboard, 1, 1),
    tile(16, CampaignKind.Billboard, 1, 1)
]

export const GOURMET_GUIDES: readonly CampaignTile[] = [17, 18, 19, 20].map((number) =>
    tile(number, CampaignKind.GourmetGuide, 1, 1)
)

// The giant billboards carry no number; they are numbered here after every other tile, which
// changes nothing, as they alone reach the rural area and it takes any amount of demand.
export const GIANT_BILLBOARDS: readonly CampaignTile[] = [21, 22, 23, 24].map((number) =>
    tile(number, CampaignKind.GiantBillboard, 1, 1)
)

const BILLBOARDS_LEFT_OUT: Record<number, readonly number[]> = {
    2: [12, 15, 16],
    3: [15, 16],
    4: [16],
    5: [],
    6: []
}

const ALL_TILES = [...CAMPAIGN_TILES, ...GOURMET_GUIDES, ...GIANT_BILLBOARDS]

export function campaignTile(number: number): CampaignTile {
    const found = ALL_TILES.find((candidate) => candidate.number === number)
    assertExists(found, `No campaign tile ${number}`)
    return found
}

export type CampaignTileSet = { playerCount: number; guides: boolean; giantBillboards: boolean }

export function campaignTilesFor(set: CampaignTileSet): CampaignTile[] {
    const leftOut = BILLBOARDS_LEFT_OUT[set.playerCount]
    assertExists(leftOut, `No campaign tiles for ${set.playerCount} players`)
    return [
        ...CAMPAIGN_TILES.filter((candidate) => !leftOut.includes(candidate.number)),
        ...(set.guides ? GOURMET_GUIDES : []),
        ...(set.giantBillboards ? GIANT_BILLBOARDS : [])
    ]
}
