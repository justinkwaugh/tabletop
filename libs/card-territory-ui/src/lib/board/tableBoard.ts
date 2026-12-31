import {
    DIRECTIONS,
    type Facing,
    isSpace,
    neighbours,
    type PyramidSize,
    type Space,
    SpaceKind,
    stepFrom
} from '@tabletop/card-territory'

// A card face up on the board, as the shared board draws it.
export type TableTerritory = { x: number; y: number; cardId: number }

// A pyramid on the board; one without a facing stands up.
export type TablePyramid = { id: number; x: number; y: number; facing?: Facing }

// The board as the shared table draws it: the cards and the pyramids on and around them.
export type TableBoard = {
    readonly territories: readonly TableTerritory[]
    readonly pyramids: readonly TablePyramid[]
}

// What a pyramid's id says of it in a title: its colour and its size.
export type PieceRules = {
    factionOf(pieceId: number): number
    sizeOf(pieceId: number): PyramidSize
}

export function territoryOn(board: TableBoard, space: Space): TableTerritory | undefined {
    return board.territories.find((territory) => territory.x === space.x && territory.y === space.y)
}

export function kindOn(board: TableBoard, space: Space): SpaceKind {
    if (!isSpace(space)) return SpaceKind.Void
    if (territoryOn(board, space)) return SpaceKind.Territory
    return neighbours(space).some((neighbour) => territoryOn(board, neighbour))
        ? SpaceKind.Wasteland
        : SpaceKind.Void
}

// Every space a pyramid or territory could be sent to: the board and one ring of wasteland.
export function spacesOnBoard(board: TableBoard): Space[] {
    const seen = new Map<string, Space>()
    const add = (space: Space) => {
        if (isSpace(space)) seen.set(`${space.x},${space.y}`, space)
    }
    for (const territory of board.territories) {
        add(territory)
        for (const direction of DIRECTIONS) add(stepFrom(territory, direction))
    }
    for (const pyramid of board.pyramids) add(pyramid)
    return [...seen.values()]
}
