import type { Square } from '@tabletop/ponte-del-diavolo'
import type { BoardView } from './view.js'

// A shape worked out once for each square in each view, then looked up: the board asks for the
// same squares' shapes after every move, and a view changes only when a toggle turns or tilts it.
export class SquareMemo<T> {
    private readonly known = new Map<BoardView, Map<number, T>>()

    constructor(private readonly make: (view: BoardView, at: Square) => T) {}

    get(view: BoardView, at: Square): T {
        let shapes = this.known.get(view)
        if (shapes === undefined) {
            shapes = new Map()
            this.known.set(view, shapes)
        }
        const key = at.column * 64 + at.row
        let shape = shapes.get(key)
        if (shape === undefined) {
            shape = this.make(view, at)
            shapes.set(key, shape)
        }
        return shape
    }
}
