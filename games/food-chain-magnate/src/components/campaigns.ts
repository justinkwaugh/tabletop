import { assertExists } from '@tabletop/common'

export enum CampaignKind {
    Billboard = 'billboard',
    Mailbox = 'mailbox',
    Airplane = 'airplane',
    Radio = 'radio'
}

// From the least to the most senior kind: a marketeer may place their own kind or any before it.
export const CAMPAIGN_KINDS: readonly CampaignKind[] = [
    CampaignKind.Billboard,
    CampaignKind.Mailbox,
    CampaignKind.Airplane,
    CampaignKind.Radio
]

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

const BILLBOARDS_LEFT_OUT: Record<number, readonly number[]> = {
    2: [12, 15, 16],
    3: [15, 16],
    4: [16],
    5: []
}

export function campaignTile(number: number): CampaignTile {
    const found = CAMPAIGN_TILES.find((candidate) => candidate.number === number)
    assertExists(found, `No campaign tile ${number}`)
    return found
}

export function campaignTilesFor(playerCount: number): CampaignTile[] {
    const leftOut = BILLBOARDS_LEFT_OUT[playerCount]
    assertExists(leftOut, `No campaign tiles for ${playerCount} players`)
    return CAMPAIGN_TILES.filter((candidate) => !leftOut.includes(candidate.number))
}

export function kindRank(kind: CampaignKind): number {
    return CAMPAIGN_KINDS.indexOf(kind)
}
