import { cellPoint, type CellId } from '../components/map.js'
import type { Board } from './board.js'

type NodeId = string

// The monuments a path stops at on its way, in the order it reaches them.
export type HubRoute = {
    hubs: CellId[]
}

type LegCost = { steps: number; length: number; before?: CellId }

// A step leads to any of the eight squares around a square, and a whole body of water is a
// single step however large it is. For Simbi's player, craftsmen and resources that touch along
// a side are a single step in the same way.
export class Transport {
    private readonly monuments: ReadonlySet<CellId>
    private readonly areas = new Map<CellId, NodeId>()
    private readonly members = new Map<NodeId, CellId[]>()
    private readonly areaNeighbours = new Map<NodeId, NodeId[]>()
    private readonly reaches = new Map<string, Map<NodeId, number>>()

    constructor(
        private readonly board: Board,
        monumentCells: readonly CellId[],
        flowing = false
    ) {
        this.monuments = new Set(monumentCells)
        for (const cell of board.squares.keys()) {
            const body = board.waterBody(cell)
            if (body !== undefined) this.join(`water:${body}`, cell)
        }
        if (!flowing) return
        board.touchingGroups().forEach((cells, index) => {
            for (const cell of cells) this.join(`group:${index}`, cell)
        })
    }

    private join(node: NodeId, cell: CellId) {
        this.areas.set(cell, node)
        const cells = this.members.get(node)
        if (cells) cells.push(cell)
        else this.members.set(node, [cell])
    }

    private nodeOf(cell: CellId): NodeId {
        return this.areas.get(cell) ?? cell
    }

    private neighbourNodes(node: NodeId): NodeId[] {
        const cells = this.members.get(node)
        if (!cells) return this.board.neighbours(node).map((square) => this.nodeOf(square.cell))
        let nodes = this.areaNeighbours.get(node)
        if (!nodes) {
            const found = new Set<NodeId>()
            for (const cell of cells) {
                for (const square of this.board.neighbours(cell))
                    found.add(this.nodeOf(square.cell))
            }
            found.delete(node)
            nodes = [...found]
            this.areaNeighbours.set(node, nodes)
        }
        return nodes
    }

    // A path that may use hubs ends at any monument it comes to: reached, never crossed.
    private endsAtMonument(
        place: CellId,
        starts: ReadonlySet<CellId>,
        stopAtMonuments: boolean
    ): boolean {
        return stopAtMonuments && this.monuments.has(place) && !starts.has(place)
    }

    private reach(
        sources: readonly CellId[],
        range: number,
        stopAtMonuments: boolean
    ): Map<NodeId, number> {
        const key = `${[...sources].sort().join(';')}|${range}|${stopAtMonuments}`
        const known = this.reaches.get(key)
        if (known) return known
        const steps = new Map<NodeId, number>()
        let frontier: NodeId[] = []
        for (const source of sources) {
            const node = this.nodeOf(source)
            if (steps.has(node)) continue
            steps.set(node, 0)
            frontier.push(node)
        }
        const starts = new Set(frontier)
        for (let distance = 1; distance <= range && frontier.length > 0; distance++) {
            const next: NodeId[] = []
            for (const node of frontier) {
                if (this.endsAtMonument(node, starts, stopAtMonuments)) continue
                for (const neighbour of this.neighbourNodes(node)) {
                    if (steps.has(neighbour)) continue
                    steps.set(neighbour, distance)
                    next.push(neighbour)
                }
            }
            frontier = next
        }
        this.reaches.set(key, steps)
        return steps
    }

    private touches(steps: Map<NodeId, number>, cells: readonly CellId[]): boolean {
        return cells.some((cell) => steps.has(this.nodeOf(cell)))
    }

    // Range without hubs, as a craftsman reaches for resources: monuments do not stand in the way.
    inRange(from: readonly CellId[], to: readonly CellId[], range: number): boolean {
        return this.touches(this.reach(from, range, false), to)
    }

    cellsInRange(from: readonly CellId[], candidates: readonly CellId[], range: number): CellId[] {
        const steps = this.reach(from, range, false)
        return candidates.filter((cell) => steps.has(this.nodeOf(cell)))
    }

    private fewerStepsThenShorter(a: LegCost, b: LegCost): boolean {
        return a.steps < b.steps || (a.steps === b.steps && a.length < b.length)
    }

    private nearestOpen(
        open: ReadonlySet<CellId>,
        costs: ReadonlyMap<CellId, LegCost>
    ): [CellId, LegCost] | undefined {
        let nearest: [CellId, LegCost] | undefined
        for (const cell of open) {
            const cost = costs.get(cell)
            if (cost && (!nearest || this.fewerStepsThenShorter(cost, nearest[1]))) {
                nearest = [cell, cost]
            }
        }
        return nearest
    }

    private pathBackFrom(end: CellId, costs: ReadonlyMap<CellId, LegCost>): CellId[] {
        const path: CellId[] = []
        for (let at: CellId | undefined = end; at; at = costs.get(at)?.before) path.unshift(at)
        return path
    }

    legPath(
        from: readonly CellId[],
        to: readonly CellId[],
        range: number,
        stopAtMonuments: boolean
    ): CellId[] | undefined {
        const starts = new Set(from)
        const ends = new Set(to)
        const costs = new Map<CellId, LegCost>()
        const open = new Set<CellId>()
        for (const cell of from) {
            costs.set(cell, { steps: 0, length: 0 })
            open.add(cell)
        }
        for (
            let nearest = this.nearestOpen(open, costs);
            nearest;
            nearest = this.nearestOpen(open, costs)
        ) {
            const [cell, reached] = nearest
            open.delete(cell)
            if (ends.has(cell)) return this.pathBackFrom(cell, costs)
            if (this.endsAtMonument(cell, starts, stopAtMonuments)) continue
            const here = cellPoint(cell)
            const area = this.areas.get(cell)
            for (const square of this.board.neighbours(cell)) {
                const sameArea = area !== undefined && this.areas.get(square.cell) === area
                const steps = reached.steps + (sameArea ? 0 : 1)
                if (steps > range) continue
                const length = reached.length + Math.hypot(square.x - here.x, square.y - here.y)
                const cost = { steps, length, before: cell }
                const known = costs.get(square.cell)
                if (known && !this.fewerStepsThenShorter(cost, known)) continue
                costs.set(square.cell, cost)
                open.add(square.cell)
            }
        }
        return undefined
    }

    // The route with the fewest hubs is the one taken and charged (docs/rulings.md, open
    // question 4). The squares a route starts from are not hubs.
    hubRoute(from: readonly CellId[], to: readonly CellId[], range: number): HubRoute | undefined {
        const first = this.reach(from, range, true)
        if (this.touches(first, to)) return { hubs: [] }
        const visited = new Set<CellId>(from)
        let frontier: HubRoute[] = []
        const extend = (route: HubRoute, steps: Map<NodeId, number>) => {
            for (const monument of this.monuments) {
                if (visited.has(monument) || !steps.has(monument)) continue
                visited.add(monument)
                frontier.push({ hubs: [...route.hubs, monument] })
            }
        }
        extend({ hubs: [] }, first)
        while (frontier.length > 0) {
            const routes = frontier
            frontier = []
            for (const route of routes) {
                const hub = route.hubs[route.hubs.length - 1]
                const steps = this.reach([hub], range, true)
                if (this.touches(steps, to)) return route
                extend(route, steps)
            }
        }
        return undefined
    }
}
