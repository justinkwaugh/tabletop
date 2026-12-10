import { pieceColor, pieceSize, type PyramidColor, type Ship } from '@tabletop/homeworlds'
import type { ActionEntry, SystemName } from './historyEntries.js'

// A piece drawn small in the text: standing as a star, lying as a ship.
export type PieceSegment = { kind: 'piece'; piece: number; ship: boolean }

export type Segment =
    | { kind: 'text'; text: string }
    | PieceSegment
    | { kind: 'player'; playerId: string }
    | { kind: 'owner'; playerId: string }
    | { kind: 'system'; name: SystemName }
    | { kind: 'color'; color: PyramidColor }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const ship = (piece: number): Segment => ({ kind: 'piece', piece, ship: true })
const star = (piece: number): Segment => ({ kind: 'piece', piece, ship: false })

// A system by the name its label carries on the map.
function system(name: SystemName): Segment[] {
    return [{ kind: 'system', name }]
}

function at(name: SystemName | undefined): Segment[] {
    return name === undefined ? [] : [text(' at '), ...system(name)]
}

function abandoning(name: SystemName | undefined, abandoned: boolean): Segment[] {
    return abandoned && name !== undefined ? [text(', abandoning '), ...system(name)] : []
}

function listed(items: Segment[][]): Segment[] {
    return items.flatMap((item, index) => [
        ...(index === 0 ? [] : [text(index === items.length - 1 ? ' and ' : ', ')]),
        ...item
    ])
}

// Destroyed ships grouped by owner, in the order the catastrophe found them.
function shipsByOwner(ships: Ship[]): Segment[][] {
    const owners = [...new Set(ships.map((destroyed) => destroyed.ownerId))]
    return owners.map((ownerId) => [
        { kind: 'owner', playerId: ownerId },
        text(' '),
        ...ships
            .filter((destroyed) => destroyed.ownerId === ownerId)
            .map((destroyed) => ship(destroyed.piece))
    ])
}

function catastropheLosses(entry: ActionEntry & { kind: 'catastrophe' }): Segment[] {
    return [
        text(', destroying '),
        ...listed([...entry.stars.map((piece) => [star(piece)]), ...shipsByOwner(entry.ships)]),
        ...(entry.emptied ? [text(', leaving '), ...system(entry.at), text(' empty')] : [])
    ]
}

const SIZE_WORD = ['', 'Small', 'Medium', 'Large']

export function pieceName(piece: number): string {
    return `${SIZE_WORD[pieceSize(piece)]} ${pieceColor(piece)}`
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line; the history panel uses the full one.
export function stepSegments(entry: ActionEntry, brief = false): Segment[] {
    switch (entry.kind) {
        case 'homeworld':
            return [
                text(' built a homeworld of '),
                star(entry.stars[0] ?? 0),
                text(' and '),
                star(entry.stars[1] ?? 0),
                text(' with '),
                ship(entry.ship)
            ]
        case 'build':
            return [text(' built '), ship(entry.piece), ...at(entry.at)]
        case 'move':
            return [
                text(' moved '),
                ship(entry.ship),
                ...(brief ? [] : [text(' from '), ...system(entry.from)]),
                text(' to '),
                ...system(entry.to),
                ...(brief ? [] : abandoning(entry.from, entry.abandoned))
            ]
        case 'discover':
            return [
                text(' discovered '),
                star(entry.star),
                text(' '),
                ...system({ kind: 'star', piece: entry.star }),
                ...(brief ? [] : [text(' from '), ...system(entry.from)]),
                text(' with '),
                ship(entry.ship),
                ...(brief ? [] : abandoning(entry.from, entry.abandoned))
            ]
        case 'capture':
            return [
                text(' captured '),
                ship(entry.ship),
                ...(brief
                    ? []
                    : [
                          text(' from '),
                          { kind: 'player', playerId: entry.fromOwnerId } satisfies Segment,
                          ...at(entry.at)
                      ])
            ]
        case 'trade':
            return [
                text(' traded '),
                ship(entry.ship),
                text(' for '),
                ship(entry.piece),
                ...(brief ? [] : at(entry.at))
            ]
        case 'sacrifice': {
            const actions = pieceSize(entry.ship)
            return [
                text(' sacrificed '),
                ship(entry.ship),
                ...(brief ? [] : at(entry.at)),
                text(` for ${actions} `),
                { kind: 'color', color: pieceColor(entry.ship) },
                text(` action${actions > 1 ? 's' : ''}`),
                ...(brief ? [] : abandoning(entry.at, entry.abandoned))
            ]
        }
        case 'catastrophe':
            return [
                text(' blew up '),
                { kind: 'color', color: entry.color },
                text(' at '),
                ...system(entry.at),
                ...(brief ? [] : catastropheLosses(entry))
            ]
        case 'endTurn':
            return [
                text(
                    entry.passed
                        ? ' passed'
                        : entry.unused > 0
                          ? ` ended the turn, ${entry.unused} action${entry.unused === 1 ? '' : 's'} unused`
                          : ' ended the turn'
                )
            ]
    }
}
