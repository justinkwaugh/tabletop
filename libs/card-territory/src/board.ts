import * as Type from 'typebox'
import { assertExists, Hydratable } from '@tabletop/common'
import {
    Coordinate,
    isConnected,
    isSpace,
    neighbours,
    sameSpace,
    type Space,
    spaceKey,
    spaceOf,
    stepFrom
} from './grid.js'
import { Facing, type PyramidSize, type PyramidStock } from './pyramids.js'

// A pyramid on the board, standing on a card or in the wasteland beside one.
export function PlacedPyramidSchema(pieceId: Type.TInteger) {
    return Type.Object({ id: pieceId, x: Coordinate, y: Coordinate })
}
export type PlacedPyramid = { id: number; x: number; y: number }

// A pyramid whose orientation decides what it targets.
export function OrientedPyramidSchema(pieceId: Type.TInteger) {
    return Type.Object({
        id: pieceId,
        x: Coordinate,
        y: Coordinate,
        facing: Type.Enum(Facing)
    })
}
export type OrientedPyramid = PlacedPyramid & { facing: Facing }

// The space an oriented pyramid acts on: its own when it points up, otherwise the next one along.
export function targetSpaceOf(pyramid: OrientedPyramid): Space {
    return pyramid.facing === Facing.Up ? spaceOf(pyramid) : stepFrom(pyramid, pyramid.facing)
}

export enum SpaceKind {
    // A card is there.
    Territory = 'territory',
    // No card, but one beside it: pyramids may stand here.
    Wasteland = 'wasteland',
    // Nothing near: a pyramid here is lost.
    Void = 'void'
}

// The cards laid on the table and the pyramids on and around them. Titles give it their own
// territory and pyramid shapes and their pyramid stock.
export abstract class HydratedPyramidBoard<
    S extends Type.TSchema,
    T extends Space,
    P extends PlacedPyramid
> extends Hydratable<S> {
    declare territories: T[]
    // In the order they came onto the board.
    declare pyramids: P[]

    protected abstract get stock(): PyramidStock

    territoryAt(space: Space): T | undefined {
        return this.territories.find((territory) => sameSpace(territory, space))
    }

    requireTerritory(space: Space): T {
        const territory = this.territoryAt(space)
        assertExists(territory, `A territory at ${space.x},${space.y}`)
        return territory
    }

    pyramid(pieceId: number): P | undefined {
        return this.pyramids.find((pyramid) => pyramid.id === pieceId)
    }

    requirePyramid(pieceId: number): P {
        const pyramid = this.pyramid(pieceId)
        assertExists(pyramid, `Pyramid ${pieceId} is on the board`)
        return pyramid
    }

    pyramidsAt(space: Space): P[] {
        return this.pyramids.filter((pyramid) => sameSpace(pyramid, space))
    }

    countAt(space: Space): number {
        return this.pyramidsAt(space).length
    }

    piecesOf(factionId: number): P[] {
        return this.pyramids.filter((pyramid) => this.stock.factionOf(pyramid.id) === factionId)
    }

    factionsAt(space: Space): number[] {
        return [
            ...new Set(this.pyramidsAt(space).map((pyramid) => this.stock.factionOf(pyramid.id)))
        ]
    }

    // A colour's pyramids of a size not on the board, lowest id first.
    stash(factionId: number, size: PyramidSize): number[] {
        return this.stock.piecesOf(factionId, size).filter((pieceId) => !this.pyramid(pieceId))
    }

    freePiece(factionId: number, size: PyramidSize): number | undefined {
        return this.stash(factionId, size)[0]
    }

    // A colour occupies a space with any pyramid of its own there.
    occupies(factionId: number, space: Space): boolean {
        return this.pyramidsAt(space).some(
            (pyramid) => this.stock.factionOf(pyramid.id) === factionId
        )
    }

    // The only colour with pyramids in a space: the one that controls it.
    holderOf(space: Space): number | undefined {
        const factions = this.factionsAt(space)
        return factions.length === 1 ? factions[0] : undefined
    }

    controls(factionId: number, space: Space): boolean {
        return this.holderOf(space) === factionId
    }

    hasOtherFaction(factionId: number, space: Space): boolean {
        return this.factionsAt(space).some((other) => other !== factionId)
    }

    // With `lifted`, as if the card there had been picked up.
    hasTerritoryNextTo(space: Space, lifted?: Space): boolean {
        return neighbours(space).some((neighbour) => {
            if (lifted && sameSpace(neighbour, lifted)) return false
            return this.territoryAt(neighbour) !== undefined
        })
    }

    kindOf(space: Space, lifted?: Space): SpaceKind {
        if (!isSpace(space)) return SpaceKind.Void
        const onLifted = lifted !== undefined && sameSpace(space, lifted)
        if (!onLifted && this.territoryAt(space)) return SpaceKind.Territory
        return this.hasTerritoryNextTo(space, lifted) ? SpaceKind.Wasteland : SpaceKind.Void
    }

    isOnBoard(space: Space): boolean {
        return this.kindOf(space) !== SpaceKind.Void
    }

    // The empty spaces beside the cards.
    wastelands(): Space[] {
        const seen = new Map<number, Space>()
        for (const territory of this.territories) {
            for (const space of neighbours(territory)) {
                if (!isSpace(space) || this.territoryAt(space)) continue
                seen.set(spaceKey(space), space)
            }
        }
        return [...seen.values()]
    }

    // Whether the cards still form one group; with `throughCorners`, cards touching only at a
    // corner count as joined.
    isWhole(throughCorners = false): boolean {
        return isConnected(this.territories, throughCorners)
    }

    // Pyramids left with no card beside them: they go back to their stashes.
    piecesInVoid(): P[] {
        return this.pyramids.filter((pyramid) => this.kindOf(pyramid) === SpaceKind.Void)
    }

    addPyramid(pyramid: P) {
        if (this.pyramid(pyramid.id)) throw Error(`Pyramid ${pyramid.id} is already on the board`)
        this.pyramids.push(pyramid)
    }

    removePyramid(pieceId: number): P {
        const index = this.pyramids.findIndex((pyramid) => pyramid.id === pieceId)
        if (index < 0) throw Error(`Pyramid ${pieceId} is not on the board`)
        const [removed] = this.pyramids.splice(index, 1)
        assertExists(removed, 'A removed pyramid')
        return removed
    }

    // A pyramid swapped for another keeps its place in the order and its spot.
    swapPyramid(pieceId: number, replacement: P) {
        const index = this.pyramids.findIndex((pyramid) => pyramid.id === pieceId)
        if (index < 0) throw Error(`Pyramid ${pieceId} is not on the board`)
        this.pyramids[index] = replacement
    }

    // Takes the pyramids left in the void off the board, returning them.
    clearVoid(): P[] {
        const lost = this.piecesInVoid().map((pyramid) => ({ ...pyramid }))
        for (const pyramid of lost) this.removePyramid(pyramid.id)
        return lost
    }

    removeTerritory(space: Space): T {
        const index = this.territories.findIndex((territory) => sameSpace(territory, space))
        if (index < 0) throw Error(`No territory at ${space.x},${space.y}`)
        const [removed] = this.territories.splice(index, 1)
        assertExists(removed, 'A removed territory')
        return removed
    }

    addTerritory(territory: T) {
        if (this.territoryAt(territory))
            throw Error(`A territory is at ${territory.x},${territory.y}`)
        this.territories.push(territory)
    }
}
