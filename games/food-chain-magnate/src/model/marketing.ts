import * as Type from 'typebox'
import { assertExists, type Point } from '@tabletop/common'
import {
    CampaignKind,
    campaignTile,
    campaignTilesFor,
    kindRank,
    type CampaignTile
} from '../components/campaigns.js'
import { employeeDefinition, type Marketing } from '../components/employees.js'
import { Good, goodsTotal, noGoods } from '../components/goods.js'
import { rectCells, type CellKey } from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import { Board, campaignFootprint } from './board.js'
import { Axis, type Campaign, type Flight, type HydratedFoodChainGameState } from './gameState.js'
import { playerRoads } from './reach.js'

export type CampaignPlacement = {
    tile: number
    cell?: Point
    turned?: boolean
    flight?: Flight
}

export function campaignTilesLeft(state: HydratedFoodChainGameState): CampaignTile[] {
    const placed = new Set(state.campaigns.map((campaign) => campaign.tile))
    return campaignTilesFor(state.players.length).filter((tile) => !placed.has(tile.number))
}

export function marketingOf(
    state: HydratedFoodChainGameState,
    playerId: string,
    employeeId: string
) {
    const marketing = employeeDefinition(
        state.getPlayerState(playerId).employee(employeeId).type
    ).marketing
    assertExists(marketing, 'That employee places no campaigns')
    return marketing
}

export function mayPlaceKind(marketing: Marketing, kind: CampaignKind): boolean {
    return kindRank(kind) <= kindRank(marketing.highest)
}

export function placementProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    marketing: Marketing,
    roads: Map<CellKey, number>,
    placement: CampaignPlacement
): string | undefined {
    const tile = campaignTile(placement.tile)
    if (!campaignTilesLeft(state).some((left) => left.number === tile.number)) {
        return 'That campaign tile is not in the stock'
    }
    if (!mayPlaceKind(marketing, tile.kind)) return 'This marketeer cannot place that campaign'
    if (tile.kind === CampaignKind.Airplane) {
        const flight = placement.flight
        if (!flight || placement.cell) return 'An airplane flies along the edge of the map'
        const length = flight.axis === Axis.Row ? board.height : board.width
        if (flight.start + tile.width > length) return 'The airplane would leave the map'
        const parked = state.campaigns.some((other) => {
            const beside = other.flight
            if (!beside || beside.axis !== flight.axis || beside.fromEnd !== flight.fromEnd) {
                return false
            }
            const width = campaignTile(other.tile).width
            return flight.start < beside.start + width && beside.start < flight.start + tile.width
        })
        return parked ? 'Another airplane stands at that edge' : undefined
    }
    const cell = placement.cell
    if (!cell || placement.flight) return 'That campaign lies on the map'
    const { width, height } = campaignFootprint(tile, placement.turned ?? false)
    const cells = rectCells(cell, width, height)
    if (!cells.every((covered) => board.contains(covered))) return 'That is off the map'
    if (!board.allFree(cells)) return 'A campaign needs empty squares'
    if (marketing.range === undefined) {
        return board.touchesRoad(cells) ? undefined : 'A campaign must lie beside a road'
    }
    const distance = board.distanceTo(cells, roads)
    if (distance === undefined) return 'No road leads there from your restaurants'
    return distance <= marketing.range ? undefined : 'That is out of this marketeer’s range'
}

export function marketeerRoads(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string
): Map<CellKey, number> {
    return playerRoads(state, board, playerId, true)
}

export type DemandPlaced = Type.Static<typeof DemandPlaced>
export const DemandPlaced = Type.Object({ house: Type.Integer(), count: Type.Integer() })

export type CampaignRun = Type.Static<typeof CampaignRun>
export const CampaignRun = Type.Object({
    tile: Type.Integer(),
    playerId: Type.String(),
    good: Type.Enum(Good),
    placed: Type.Array(DemandPlaced),
    ended: Type.Boolean()
})

export function goodsPerTurn(state: HydratedFoodChainGameState, campaign: Campaign): number {
    const radio = campaignTile(campaign.tile).kind === CampaignKind.Radio
    return radio && state.getPlayerState(campaign.playerId).has(MilestoneId.FirstRadio) ? 2 : 1
}

export function demandOf(state: HydratedFoodChainGameState, house: number) {
    return state.demand[String(house)] ?? noGoods()
}

export function runCampaigns(state: HydratedFoodChainGameState): CampaignRun[] {
    const board = new Board(state)
    const results: CampaignRun[] = []
    const running = [...state.campaigns].sort((a, b) => a.tile - b.tile)
    for (const campaign of running) {
        const placed: DemandPlaced[] = []
        for (const house of board.reach(campaign)) {
            const demand = demandOf(state, house.house)
            const room = board.demandLimit(house) - goodsTotal(demand)
            const count = Math.min(room, goodsPerTurn(state, campaign))
            if (count <= 0) continue
            demand[campaign.good] += count
            state.demand[String(house.house)] = demand
            placed.push({ house: house.house, count })
        }
        const ended = campaign.turns === 1
        if (campaign.turns !== undefined) {
            if (ended) {
                state.campaigns = state.campaigns.filter((other) => other.tile !== campaign.tile)
            } else {
                campaign.turns -= 1
            }
        }
        results.push({
            tile: campaign.tile,
            playerId: campaign.playerId,
            good: campaign.good,
            placed,
            ended
        })
    }
    return results
}

export function campaignSites(
    state: HydratedFoodChainGameState,
    board: Board,
    marketing: Marketing,
    roads: Map<CellKey, number>,
    tile: number,
    turned: boolean
): Point[] {
    const sites: Point[] = []
    for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
            const cell = { x, y }
            if (!placementProblem(state, board, marketing, roads, { tile, cell, turned })) {
                sites.push(cell)
            }
        }
    }
    return sites
}

export function airplaneSites(
    state: HydratedFoodChainGameState,
    board: Board,
    marketing: Marketing,
    tile: number
): Flight[] {
    const sites: Flight[] = []
    for (const axis of [Axis.Row, Axis.Column]) {
        const length = axis === Axis.Row ? board.height : board.width
        for (let start = 0; start < length; start++) {
            for (const fromEnd of [false, true]) {
                const flight = { axis, start, fromEnd }
                if (!placementProblem(state, board, marketing, new Map(), { tile, flight })) {
                    sites.push(flight)
                }
            }
        }
    }
    return sites
}
