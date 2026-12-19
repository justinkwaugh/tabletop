import * as Type from 'typebox'
import { assertExists, type Point } from '@tabletop/common'
import {
    CampaignKind,
    campaignTile,
    campaignTilesFor,
    liesOffTheMap,
    type CampaignTile
} from '../components/campaigns.js'
import { EmployeeType, employeeDefinition, type Marketing } from '../components/employees.js'
import { Good, goodsTotal, noGoods } from '../components/goods.js'
import { RURAL_AREA, rectCells, sameCell, type CellKey } from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import {
    APARTMENT_DEMAND_FACTOR,
    DEMAND_TOKEN_BONUS,
    GIANT_BILLBOARD_GOODS
} from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import { Till } from './bank.js'
import { Board, campaignFootprint } from './board.js'
import {
    Axis,
    type Bonus,
    type Campaign,
    type Flight,
    type HydratedFoodChainGameState
} from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { playerRoads } from './reach.js'
import { ReserveOutcome } from './reserve.js'
import { airplaneBerth } from './rural.js'

export type CampaignPlacement = {
    tile: number
    cell?: Point
    turned?: boolean
    flight?: Flight
}

export function campaignTilesLeft(state: HydratedFoodChainGameState): CampaignTile[] {
    const placed = new Set(state.campaigns.map((campaign) => campaign.tile))
    return campaignTilesFor({
        playerCount: state.players.length,
        guides: state.inPlay(EmployeeType.GourmetFoodCritic),
        giantBillboards: state.inPlay(EmployeeType.RuralMarketeer)
    }).filter((tile) => !placed.has(tile.number))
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
    return marketing.kinds.includes(kind)
}

export type SecondCampaign = {
    employeeId: string
    kind: CampaignKind
    good: Good
    turns: number
}

// The second campaign a milestone allows goes out with the first: the same marketeer places a
// tile of the same kind, for the same item and length.
export function secondCampaign(state: HydratedFoodChainGameState, bonus: Bonus): SecondCampaign {
    const { firstCampaignTile, turns } = bonus
    assertExists(firstCampaignTile, 'That milestone gives no second campaign')
    assertExists(turns, 'A second campaign runs as long as the first')
    const first = state.campaigns.find((campaign) => campaign.tile === firstCampaignTile)
    assertExists(first, 'The first campaign is no longer out')
    assertExists(first.marketeerId, 'The first campaign has a marketeer')
    return {
        employeeId: first.marketeerId,
        kind: campaignTile(first.tile).kind,
        good: first.good,
        turns
    }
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
        return 'That campaign tile is not in the supply'
    }
    if (!mayPlaceKind(marketing, tile.kind)) return 'This marketeer cannot place that campaign'
    if (tile.kind === CampaignKind.Airplane) {
        const flight = placement.flight
        if (!flight || placement.cell) return 'An airplane must be placed along the edge of the map'
        const [first, end] =
            flight.axis === Axis.Row ? [board.top, board.bottom] : [board.left, board.right]
        if (flight.start < first || flight.start + tile.width > end) {
            return 'The airplane would leave the map'
        }
        const parked = state.campaigns.some((other) => {
            const beside = other.flight
            if (!beside || beside.axis !== flight.axis || beside.fromEnd !== flight.fromEnd) {
                return false
            }
            const width = campaignTile(other.tile).width
            return flight.start < beside.start + width && beside.start < flight.start + tile.width
        })
        if (parked) return 'Another airplane is already at that edge'
        const berth = airplaneBerth(board, flight, tile.width)
        return state.offramps.some((offramp) =>
            offramp.cells.some((cell) => berth.some((other) => sameCell(cell, other)))
        )
            ? 'A highway offramp is already at that edge'
            : undefined
    }
    if (liesOffTheMap(tile.kind)) {
        return placement.cell || placement.flight
            ? 'That campaign is placed beside the map, not on it'
            : undefined
    }
    const cell = placement.cell
    if (!cell || placement.flight) return 'That campaign is placed on the map, not beside it'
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
export const DemandPlaced = Type.Object({
    house: Type.Number(),
    good: Type.Enum(Good),
    count: Type.Integer()
})

export type CampaignRun = Type.Static<typeof CampaignRun>
export const CampaignRun = Type.Object({
    tile: Type.Integer(),
    playerId: Type.String(),
    good: Type.Enum(Good),
    placed: Type.Array(DemandPlaced),
    // What the chain was paid for the demand its marketeer's campaign placed.
    income: Type.Integer(),
    ended: Type.Boolean()
})

export type MarketingReport = Type.Static<typeof MarketingReport>
export const MarketingReport = Type.Object({
    // Every campaign in the order it ran; with mass marketeers at work they all run again.
    runs: Type.Array(CampaignRun),
    rounds: Type.Integer(),
    // What a CFO adds to the money a chain's campaigns brought it.
    cfoBonuses: Type.Array(Type.Object({ playerId: Type.String(), bonus: Type.Integer() })),
    bankBroke: Type.Integer(),
    reserveOpened: Type.Optional(ReserveOutcome)
})

export function hasCfo(player: HydratedFoodChainPlayerState): boolean {
    return (
        player.has(MilestoneId.FirstToHaveHundred) || player.workersOf(EmployeeType.Cfo).length > 0
    )
}

export function goodsPerTurn(state: HydratedFoodChainGameState, campaign: Campaign): number {
    const kind = campaignTile(campaign.tile).kind
    if (kind === CampaignKind.GiantBillboard) return GIANT_BILLBOARD_GOODS
    const radio = kind === CampaignKind.Radio
    return radio && state.getPlayerState(campaign.playerId).has(MilestoneId.FirstRadio) ? 2 : 1
}

export function demandOf(state: HydratedFoodChainGameState, house: number) {
    return state.demand[String(house)] ?? noGoods()
}

// Each mass marketeer at work, whoever's, has every campaign run once more.
export function campaignRounds(state: HydratedFoodChainGameState): number {
    return state.players.reduce(
        (rounds, player) =>
            player
                .workers()
                .reduce(
                    (total, employee) =>
                        total + (employeeDefinition(employee.type).campaignRuns ?? 0),
                    rounds
                ),
        1
    )
}

type Audience = { house: number; room: number; tokens: number }

// An apartment building takes two for every one advertised, and like the rural area it takes
// any amount.
function audience(state: HydratedFoodChainGameState, board: Board, campaign: Campaign): Audience[] {
    const each = goodsPerTurn(state, campaign)
    if (campaignTile(campaign.tile).kind === CampaignKind.GiantBillboard) {
        return [{ house: RURAL_AREA, room: Number.POSITIVE_INFINITY, tokens: each }]
    }
    return board.reach(campaign).map((house) => ({
        house: house.house,
        room: board.demandLimit(house) - goodsTotal(demandOf(state, house.house)),
        tokens: each * (house.apartment ? APARTMENT_DEMAND_FACTOR : 1)
    }))
}

function advertise(
    state: HydratedFoodChainGameState,
    board: Board,
    campaign: Campaign,
    good: Good
): DemandPlaced[] {
    const placed: DemandPlaced[] = []
    for (const listener of audience(state, board, campaign)) {
        const count = Math.min(listener.room, listener.tokens)
        if (count <= 0) continue
        const key = String(listener.house)
        const demand = demandOf(state, listener.house)
        demand[good] += count
        state.demand[key] = demand
        // Demand from a tile a milestone placed is nobody's work (the designer on the forum, 2021).
        const from = state.marketedBy[key] ?? []
        if (!campaign.free && !from.includes(campaign.playerId)) {
            state.marketedBy[key] = [...from, campaign.playerId]
        }
        placed.push({ house: listener.house, good, count })
    }
    return placed
}

// Campaigns run in the order of their numbers; the turn they have run for comes off only after
// the last round of them.
export function runCampaigns(state: HydratedFoodChainGameState, rules: Rules): MarketingReport {
    const board = new Board(state)
    const till = new Till(state, rules)
    const rounds = campaignRounds(state)
    const runs: CampaignRun[] = []
    const running = [...state.campaigns].sort((a, b) => a.tile - b.tile)
    for (let round = 1; round <= rounds; round++) {
        for (const campaign of running) {
            const placed = [
                campaign.good,
                ...(campaign.secondGood ? [campaign.secondGood] : [])
            ].flatMap((good) => advertise(state, board, campaign, good))
            const owner = state.getPlayerState(campaign.playerId)
            const tokens = placed.reduce((total, entry) => total + entry.count, 0)
            // The campaigns of a bankrupt chain run their course and pay nobody.
            const paid =
                !campaign.free &&
                owner.has(MilestoneId.FirstMarketeerUsed) &&
                !state.bankrupt.includes(owner.playerId)
            const income = paid ? tokens * DEMAND_TOKEN_BONUS : 0
            till.settle(owner, income)
            const ended = round === rounds && campaign.turns === 1
            runs.push({
                tile: campaign.tile,
                playerId: campaign.playerId,
                good: campaign.good,
                placed,
                income,
                ended
            })
        }
    }
    for (const campaign of running) {
        if (campaign.turns === undefined) continue
        if (campaign.turns === 1) {
            state.campaigns = state.campaigns.filter((other) => other.tile !== campaign.tile)
        } else {
            campaign.turns -= 1
        }
    }
    // The CFO's half comes at the end of the phase, rounded up by itself (the designer on the
    // forum, 2020).
    const cfoBonuses: MarketingReport['cfoBonuses'] = []
    for (const playerId of new Set(running.map((campaign) => campaign.playerId))) {
        const owner = state.getPlayerState(playerId)
        const income = till.earningsOf(playerId)
        if (income === 0 || !hasCfo(owner)) continue
        const bonus = Math.ceil(income / 2)
        till.settle(owner, bonus)
        cfoBonuses.push({ playerId, bonus })
    }
    return {
        runs,
        rounds,
        cfoBonuses,
        bankBroke: till.broke,
        ...(till.reserveOpened ? { reserveOpened: till.reserveOpened } : {})
    }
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
    for (const cell of board.cells()) {
        if (!placementProblem(state, board, marketing, roads, { tile, cell, turned })) {
            sites.push(cell)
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
        const [first, end] =
            axis === Axis.Row ? [board.top, board.bottom] : [board.left, board.right]
        for (let start = first; start < end; start++) {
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
