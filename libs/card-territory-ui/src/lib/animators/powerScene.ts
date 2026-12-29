import type { Point } from '@tabletop/common'
import { Facing, type Space } from '@tabletop/card-territory'
import type { CardLayout } from '../board/geometry.js'
import type { PlacedPiece } from '../board/placement.js'
import type { TablePyramid, TableTerritory } from '../board/tableBoard.js'
import type { BoardView } from '../board/view.js'
import type { RocketFlight } from './rocket.js'
import { TEMPO } from './tempo.js'
import type { DrawnEffect } from './effects/drawnEffect.js'
import type { Charge, Flavour, Outline } from './effects/powerEffects.svelte.js'

// How long a pyramid takes to move, a pyramid to turn and a card to fly on the board.
export const MOVE_TIME = 0.42 * TEMPO
export const TURN_TIME = 0.5 * TEMPO
export const FLY_TIME = 0.62 * TEMPO
export const DROP_TIME = 0.3 * TEMPO
// When a pyramid new to the board lands on it, its card, if any, already there.
export const LAND_TIME = MOVE_TIME * 0.4 + DROP_TIME
// How long a pyramid takes to go down through one gate and up through another.
export const GATE_TIME = 0.8 * TEMPO

// A power's flavour over the board: the effect, the ring each minion that acts flashes, the
// pyramid a blow shatters, and the card it lands, whose flight the flavour waits for. A title's
// own flavour may play over the effect (`extra`), and a pyramid may go through a gate rather than
// cross the table, or appear where it stands, as `appears` has it, rather than drop there.
export type PowerShow = Flavour & {
    shattered?: number
    landing?: number
    gated?: number
    // A standing pyramid flown to its space like a rocket (rocket.ts).
    rocket?: RocketFlight
    appears?: Appearance
    // A pyramid exchanged for another on its space, moved as the flavour has it.
    exchange?: Exchange
    // A pyramid leaving the board, moved as the flavour has it.
    leaves?: Departure
    // Played over the board at rest once the change has shown, as the game's end is.
    after?: DrawnEffect
}

// How a pyramid new to the board comes up on its place, `t` seconds in.
export type Appearance = { pieceId: number; length: number; pose(t: number): Stance }

// How a pyramid takes the place of another on its space, `t` seconds in: how far the two have slid
// from where the old one stood to where the new one stands, and each one's height up the screen from
// there, its size and how much it and its pips show.
export type Exchange = {
    pieceId: number
    length: number
    pose(t: number): { along: number; gone: Stance; placed: Stance }
}
// As a pyramid goes, `t` seconds in.
export type Departure = { pieceId: number; length: number; pose(t: number): Stance }

// How a flavour has a pyramid stand: how far across and up the screen from its place, its size, how much it
// and its pips show, the part of it that shows (SVG path data about its foot in its own units, a
// second loop inside the first leaving a hole), and the size of its shadow, kept on the table.
export type Stance = {
    across?: number
    up: number
    scale: number
    opacity: number
    pips?: number
    clip?: string
    shadow?: number
}

// A change on the board as a title's power flavour reads it: the states before and after, every
// pyramid where it stood and stands, and where on screen the parts of the board are.
export type PowerScene<U> = {
    from: U
    to: U
    before: ReadonlyMap<number, PlacedPiece<TablePyramid>>
    after: ReadonlyMap<number, PlacedPiece<TablePyramid>>
    // Where a pyramid moved twice stops between.
    via?: Point
    layout: CardLayout
    view: BoardView
    // The outline round a pyramid's foot.
    round(placed: PlacedPiece<TablePyramid>): Outline
    // The outline of a card on the board.
    card(territory: TableTerritory): Outline
    // The middle of a pyramid's body on screen, where a blade leaves or strikes it.
    body(placed: PlacedPiece<TablePyramid>): Point
    // How tall a pyramid stands on screen.
    height(placed: PlacedPiece<TablePyramid>): number
    // A pyramid's tip on screen.
    tip(placed: PlacedPiece<TablePyramid>): Point
    centreOf(space: Space): Point
    territoryAt(state: U, space: Space): TableTerritory | undefined
    // A flash round each of these pyramids, as it stood, in a colour.
    chargesOf(pieceIds: readonly number[], color: string): Charge[]
}

// Whether a pyramid turning from one facing to another turns clockwise, seen from above: a
// quarter or half turn round the compass, or any turn up or down.
export function clockwise(from: Facing, to: Facing): boolean {
    const compass = [Facing.North, Facing.East, Facing.South, Facing.West]
    const a = compass.indexOf(from)
    const b = compass.indexOf(to)
    if (a < 0 || b < 0) return true
    return (b - a + 4) % 4 !== 3
}
