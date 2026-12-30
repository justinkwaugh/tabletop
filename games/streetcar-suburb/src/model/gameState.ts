import {
    assert,
    assertExists,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratedStreetcarPlayerState, StreetcarPlayerState } from './playerState.js'
import { MachineState } from '../definition/states.js'
import {
    HOUSE_COLORS,
    houseColor,
    HydratedStreetcarBoard,
    StreetcarBoard,
    type Building,
    type House
} from './board.js'
import { TOWN, EdgeId, type Cell, type CornerId } from './geometry.js'
import { LinePenalty, PENALTY_POINTS } from './penalty.js'
import type { Score } from './score.js'

export type StreetcarGameState = Type.Static<typeof StreetcarGameState>
export const StreetcarGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(StreetcarPlayerState, { minItems: 2, maxItems: 2 }),
            machineState: Type.Enum(MachineState),
            board: StreetcarBoard,
            penalty: Type.Enum(LinePenalty),
            // What the player to act has done so far this turn: the edges drawn, and whether a
            // house is taken.
            drawn: Type.Array(EdgeId, { maxItems: 2 }),
            removed: Type.Boolean()
        })
    ])
)

export const StreetcarGameStateValidator = Compile(StreetcarGameState)

export class HydratedStreetcarGameState
    extends HydratableGameState<typeof StreetcarGameState, HydratedStreetcarPlayerState>
    implements StreetcarGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedStreetcarPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedStreetcarBoard
    declare penalty: LinePenalty
    declare drawn: EdgeId[]
    declare removed: boolean

    constructor(data: StreetcarGameState) {
        super(data, StreetcarGameStateValidator)
        this.players = data.players.map((player) => new HydratedStreetcarPlayerState(player))
        this.board = new HydratedStreetcarBoard(data.board)
    }

    opponentOf(playerId: string): string {
        const opponent = this.players.find((candidate) => candidate.playerId !== playerId)
        assertExists(opponent, `${playerId} has no opponent`)
        return opponent.playerId
    }

    turnsPlayed(): number {
        return Object.values(this.turnManager.turnCounts).reduce((sum, count) => sum + count, 0)
    }

    // On the game's first turn the first player only draws lines.
    isFirstTurn(): boolean {
        return this.turnsPlayed() === 0
    }

    lineOwner(edge: EdgeId): string | undefined {
        return this.players.find((player) => player.lines.includes(edge))?.playerId
    }

    cornersOf(playerId: string): Set<CornerId> {
        return new Set(
            this.getPlayerState(playerId).lines.flatMap((edge) => [...TOWN.edgeCorners(edge)])
        )
    }

    // A free edge neither of whose corners the other player's lines touch.
    mayDraw(playerId: string, edge: number): boolean {
        return this.drawingRule(playerId)(edge)
    }

    // The edges the player may draw now: any at first, then only those touching the first edge of
    // the turn, and none after two.
    drawableEdges(playerId: string): EdgeId[] {
        return [...this.drawable(playerId)]
    }

    canDraw(playerId: string, edge: number): boolean {
        for (const candidate of this.drawable(playerId)) if (candidate === edge) return true
        return false
    }

    // Two lines a turn, or one if nothing can extend it, or none if no edge is free to draw.
    linesDone(playerId: string): boolean {
        return this.drawable(playerId).next().done === true
    }

    mayRemove(): boolean {
        return !this.removed && !this.isFirstTurn()
    }

    turnComplete(playerId: string): boolean {
        return this.linesDone(playerId) && (this.removed || this.isFirstTurn())
    }

    drawLine(playerId: string, edge: EdgeId) {
        assert(this.canDraw(playerId, edge), `${playerId} may not draw ${TOWN.edgeName(edge)}`)
        this.getPlayerState(playerId).lines.push(edge)
        this.drawn.push(edge)
    }

    removeHouse(playerId: string, cell: Cell): { house: House; built: Building[] } {
        assert(this.mayRemove(), `${playerId} may not remove a house now`)
        assert(this.board.isRemovable(cell), `No removable house on ${TOWN.cellName(cell)}`)
        const result = this.board.removeHouse(cell)
        this.getPlayerState(playerId).taken.push(result.house.id)
        this.removed = true
        return result
    }

    clearTurn() {
        this.drawn = []
        this.removed = false
    }

    // The game ends once no house can be removed.
    noHousingLimitsLeft(): boolean {
        return this.board.removableHouses().length === 0
    }

    // Each run of edges joined at corners is one line.
    linesCount(playerId: string): number {
        const lines = this.getPlayerState(playerId).lines
        const parent = new Map<CornerId, CornerId>()
        const root = (corner: CornerId): CornerId => {
            let at = corner
            for (let up = parent.get(at); up !== undefined && up !== at; up = parent.get(at)) {
                at = up
            }
            return at
        }
        for (const edge of lines) {
            const [a, b] = TOWN.edgeCorners(edge)
            if (!parent.has(a)) parent.set(a, a)
            if (!parent.has(b)) parent.set(b, b)
            parent.set(root(a), root(b))
        }
        return new Set([...parent.keys()].map(root)).size
    }

    // The buildings any corner of this player's lines touches.
    connectedBuildings(playerId: string): Building[] {
        return this.board.buildingsTouching(this.cornersOf(playerId))
    }

    // What each separate line costs.
    get penaltyPoints(): number {
        return PENALTY_POINTS[this.penalty]
    }

    score(playerId: string): Score {
        const taken = this.getPlayerState(playerId).taken.map(houseColor)
        const reached = this.connectedBuildings(playerId)
        const colors = HOUSE_COLORS.map((color) => {
            const houses = taken.filter((other) => other === color).length
            const cubes = reached
                .filter((building) => building.color === color)
                .reduce((sum, building) => sum + building.height, 0)
            return { color, houses, cubes, points: houses * cubes }
        })
        const lines = this.linesCount(playerId)
        const penalty = lines * this.penaltyPoints
        const points = colors.reduce((sum, color) => sum + color.points, 0)
        return {
            colors,
            lines,
            penalty,
            total: points - penalty,
            best: Math.max(...colors.map((color) => color.points))
        }
    }

    // The highest total wins; a tie goes to the most points in one colour, and past that it is a
    // draw.
    leaders(): string[] {
        const ranked = this.players.map((player) => ({
            playerId: player.playerId,
            score: this.score(player.playerId)
        }))
        const top = Math.max(...ranked.map((entry) => entry.score.total))
        const tied = ranked.filter((entry) => entry.score.total === top)
        const best = Math.max(...tied.map((entry) => entry.score.best))
        return tied.filter((entry) => entry.score.best === best).map((entry) => entry.playerId)
    }

    // Whether the tiebreak, rather than the totals, decided the game.
    decidedByTiebreak(): boolean {
        const [a, b] = this.players.map((player) => this.score(player.playerId).total)
        return a === b && this.winningPlayerIds.length === 1
    }

    private *drawable(playerId: string): Generator<EdgeId> {
        if (this.drawn.length >= 2) return
        const [first] = this.drawn
        const candidates =
            first === undefined ? TOWN.sides.map((_, edge) => edge) : TOWN.edgesTouching(first)
        const allowed = this.drawingRule(playerId)
        for (const edge of candidates) {
            if (allowed(edge)) yield edge
        }
    }

    private drawingRule(playerId: string): (edge: number) => boolean {
        const claimed = new Set(this.players.flatMap((player) => player.lines))
        const theirs = this.cornersOf(this.opponentOf(playerId))
        return (edge) =>
            TOWN.isEdge(edge) &&
            !claimed.has(edge) &&
            TOWN.edgeCorners(edge).every((corner) => !theirs.has(corner))
    }
}
