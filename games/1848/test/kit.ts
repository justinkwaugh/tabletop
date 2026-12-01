import { assertExists } from '@tabletop/common'
import { TileEdges, rotateTileFace, type TileEdge, type TileFace } from '@tabletop/18xx'
import { titleTestKit, type Table as TitleTable } from '../../../libs/18xx/test/titleTestKit.js'
import { Privates1848 } from '../src/companies.js'
import { Definition } from '../src/definition/gameDefinition.js'
import { Map1848 } from '../src/map.js'
import type { HydratedState1848, State1848 } from '../src/state.js'
import { StationRules1848 } from '../src/stations.js'
import { Market1848, MarketZones1848 } from '../src/stockMarket.js'
import { TileSet1848 } from '../src/tiles.js'
import { TrackRules1848 } from '../src/track.js'
import { TrainRules1848 } from '../src/trainRules.js'
import { TrainDepot1848 } from '../src/trains.js'

export type Table = TitleTable<State1848, HydratedState1848>

export const kit = titleTestKit<State1848, HydratedState1848>({
    definition: Definition,
    map: Map1848,
    tileSet: TileSet1848,
    market: Market1848,
    trackRules: TrackRules1848,
    stationRules: StationRules1848,
    trainRules: TrainRules1848,
    depot: TrainDepot1848,
    privates: Privates1848,
    parColor: MarketZones1848.par,
    home: (companyId) => Map1848.reservedLocationIds(companyId)[0]
})

/** Edits the table's state in place, as a prepared position. */
export function edit(game: Table, change: (state: State1848) => void): void {
    const state = structuredClone(game.state)
    change(state)
    game.state = state
}

/** Sells the privates in turn at their starting prices, as quickly as the sale allows. */
export function sellPrivates(game: Table): void {
    while (game.state.machineState === 'DescendingSale') {
        const sale = game.state.descendingSale
        const [lotId] = Object.keys(sale?.prices ?? {})
        if (!lotId) break
        game.act('BuyLotAtPrice', { lotId })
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
    state: State1848,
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
    const edge = TileEdges.find((candidate) => Map1848.neighbor(from, candidate)?.id === to)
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
    state: State1848,
    locationId: string,
    numbers: readonly string[],
    toward: string[]
) {
    const edges = toward.map((other) => edgeToward(locationId, other))
    for (const number of numbers) {
        const definitionId = number.includes(':') ? number : `18xx:${number}`
        const definition = TileSet1848.definitions.find((tile) => tile.id === definitionId)
        assertExists(definition, `Unknown tile ${number}`)
        for (const rotation of TileEdges) {
            if (!joins(rotateTileFace(definition.face, rotation), edges)) continue
            const [piece] = TileSet1848.availablePieces(state.tileInventory, definitionId)
            assertExists(piece, `No ${number} left`)
            state.tileInventory = TileSet1848.replace(state.tileInventory, {
                locationId,
                placement: { pieceId: piece.id, definitionId, rotation },
                returnPrevious: false
            })
            return
        }
    }
    throw new Error(`No tile joins ${toward.join()} in ${locationId}`)
}
