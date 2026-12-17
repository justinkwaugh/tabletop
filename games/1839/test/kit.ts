import { assertExists } from '@tabletop/common'
import {
    DescendingSaleModel,
    TileEdges,
    rotateTileFace,
    type TileEdge,
    type TileFace
} from '@tabletop/18xx'
import { titleTestKit, type Table as TitleTable } from '../../../libs/18xx/test/titleTestKit.js'
import { Privates1839 } from '../src/companies.js'
import { Homes1839 } from '../src/map.js'
import { Definition } from '../src/definition/gameDefinition.js'
import { Map1839 } from '../src/map.js'
import type { HydratedState1839, State1839 } from '../src/state.js'
import { DescendingSaleRules1839 } from '../src/opening.js'
import { awardedParSpaceIds } from '../src/stock.js'
import { StationRules1839 } from '../src/stations.js'
import { Market1839, MarketZones1839 } from '../src/stockMarket.js'
import { TileSet1839 } from '../src/tiles.js'
import { TrackRules1839 } from '../src/track.js'
import { TrainRules1839 } from '../src/trainRules.js'
import { TrainDepot1839 } from '../src/trains.js'

export type Table = TitleTable<State1839, HydratedState1839>

export const kit = titleTestKit<State1839, HydratedState1839>({
    definition: Definition,
    map: Map1839,
    tileSet: TileSet1839,
    market: Market1839,
    trackRules: TrackRules1839,
    stationRules: StationRules1839,
    trainRules: TrainRules1839,
    depot: TrainDepot1839,
    privates: Privates1839,
    parColor: MarketZones1839.parBrown,
    home: (companyId) => Homes1839[companyId]?.[0]
})

/** Edits the table's state in place, as a prepared position. */
export function edit(game: Table, change: (state: State1839) => void): void {
    const state = structuredClone(game.state)
    change(state)
    game.state = state
}

/** Sells the privates at their prices, or a cut, whoever can afford one, each par as it comes. */
export function sellPrivates(game: Table): void {
    while (game.state.machineState === 'DescendingSale') {
        const playerId = game.player
        assertExists(playerId, 'Someone acts in the sale')
        if (game.valid(playerId).includes('ParCompany')) {
            const { pendingPar } = game.hydrated
            assertExists(pendingPar, 'A par is pending')
            const [marketSpaceId] = awardedParSpaceIds(game.hydrated)
            game.act('ParCompany', { companyId: pendingPar.companyId, marketSpaceId })
            continue
        }
        const model = new DescendingSaleModel(game.hydrated, DescendingSaleRules1839)
        const lots = model.remainingLotIds
        const buyable = lots.find((lotId) => model.canBuy(playerId, lotId))
        const lowerable = lots.find((lotId) => model.canLower(playerId, lotId))
        if (buyable) game.act('BuyLotAtPrice', { lotId: buyable })
        else game.act('LowerLotPrice', { lotId: lowerable })
    }
}

/** A table past the private sale, its first stock round under way. */
export function opened(count = 4, seed = 7): Table {
    const game = kit.table(count, seed)
    sellPrivates(game)
    return game
}

/** Sets an owner's cash. */
export function setCash(
    state: State1839,
    owner: { kind: 'player'; playerId: string } | { kind: 'company'; companyId: string },
    amount: number
): void {
    const account = state.cash.find((entry) =>
        owner.kind === 'player'
            ? entry.owner.kind === 'player' && entry.owner.playerId === owner.playerId
            : entry.owner.kind === 'company' && entry.owner.companyId === owner.companyId
    )
    if (!account) throw new Error('No such account')
    account.amount = amount
}

/** The side of one hex that faces another. */
function edgeToward(from: string, to: string): TileEdge {
    const edge = TileEdges.find((candidate) => Map1839.neighbor(from, candidate)?.id === to)
    assertExists(edge, `${to} does not border ${from}`)
    return edge
}

/** Whether one stop of the face, or one length of plain track, runs to every one of the sides. */
function joins(face: TileFace, edges: readonly TileEdge[]): boolean {
    const sides = (path: TileFace['paths'][number]) =>
        path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
    const groups = [
        ...face.paths.map(sides),
        ...face.nodes.map((node) =>
            face.paths
                .filter((path) =>
                    path.endpoints.some((end) => end.kind === 'node' && end.nodeId === node.id)
                )
                .flatMap(sides)
        )
    ]
    return groups.some((group) => edges.every((edge) => group.includes(edge)))
}

/** Lays the first of the tiles that joins the hex's given sides, straight into the inventory. */
export function place(
    state: State1839,
    locationId: string,
    numbers: readonly string[],
    toward: string[]
) {
    const edges = toward.map((other) => edgeToward(locationId, other))
    for (const number of numbers) {
        const definitionId = number.includes(':') ? number : `18xx:${number}`
        const definition = TileSet1839.definitions.find((tile) => tile.id === definitionId)
        assertExists(definition, `Unknown tile ${number}`)
        for (const rotation of TileEdges) {
            if (!joins(rotateTileFace(definition.face, rotation), edges)) continue
            const [piece] = TileSet1839.availablePieces(state.tileInventory, definitionId)
            assertExists(piece, `No ${number} left`)
            state.tileInventory = TileSet1839.replace(state.tileInventory, {
                locationId,
                placement: { pieceId: piece.id, definitionId, rotation },
                returnPrevious: false
            })
            return
        }
    }
    throw new Error(`No tile joins ${toward.join()} in ${locationId}`)
}
