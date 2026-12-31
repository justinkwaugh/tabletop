import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    Coordinate,
    HydratedPyramidBoard,
    OrientedPyramidSchema,
    PyramidStock,
    type Space
} from '@tabletop/card-territory'
import { CardId } from './cards.js'

// Five pyramids of each size for each of up to six colours: the rulebook's full stash.
export const STOCK = new PyramidStock(5, 6)
export const PieceId = STOCK.pieceId
export const FactionId = STOCK.factionId

export const POPULATION_LIMIT = 3

export const HiddenId = Type.Integer({ minimum: 0 })

// A card in a stack: face up, or one the Wheel of Fortune laid face down, kept among the hidden
// cards.
export type FaceDown = Type.Static<typeof FaceDown>
export const FaceDown = Type.Object({ hiddenId: HiddenId })

export type Layer = Type.Static<typeof Layer>
export const Layer = Type.Union([CardId, FaceDown])

export function isFaceDown(layer: Layer): layer is FaceDown {
    return typeof layer !== 'number'
}

// The cards in a space, bottom first. Only the top one counts for anything.
export type Territory = Type.Static<typeof Territory>
export const Territory = Type.Object({
    x: Coordinate,
    y: Coordinate,
    layers: Type.Array(Layer, { minItems: 1 })
})

export type Pyramid = Type.Static<typeof Pyramid>
export const Pyramid = OrientedPyramidSchema(PieceId)

export type Board = Type.Static<typeof Board>
export const Board = Type.Object({
    territories: Type.Array(Territory),
    pyramids: Type.Array(Pyramid)
})

const BoardValidator = Compile(Board)

export class HydratedZarcanaBoard extends HydratedPyramidBoard<typeof Board, Territory, Pyramid> {
    constructor(data: Board) {
        super(data, BoardValidator)
    }

    protected get stock(): PyramidStock {
        return STOCK
    }

    topLayer(space: Space): Layer | undefined {
        return this.territoryAt(space)?.layers.at(-1)
    }

    // The face-up card on top of a space, if there is one.
    faceUpCard(space: Space): number | undefined {
        const top = this.topLayer(space)
        return top === undefined || isFaceDown(top) ? undefined : top
    }

    // Lays a card on a space, on top of any already there.
    layCard(space: Space, layer: Layer) {
        const territory = this.territoryAt(space)
        if (territory) territory.layers.push(layer)
        else this.addTerritory({ x: space.x, y: space.y, layers: [layer] })
    }

    // Takes the top card off a space, uncovering the one beneath, if any.
    liftCard(space: Space): Layer {
        const territory = this.requireTerritory(space)
        const top = territory.layers.pop()
        if (top === undefined) throw Error('A territory holds a card')
        if (territory.layers.length === 0) this.removeTerritory(space)
        return top
    }
}
