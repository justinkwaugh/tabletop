import type { Point } from '@tabletop/common'
import { sameSpace, type Space } from '@tabletop/card-territory'
import {
    asPyramidColor,
    type BoardView,
    type CardLayout,
    fx,
    type Ink,
    plasticColor,
    type PyramidColor,
    screenCentre,
    type StillInk
} from '@tabletop/card-territory-ui'
import type { HydratedZarkCityGameState } from '@tabletop/zark-city'
import { NIGHT } from '$lib/model/badgeInks.js'
import type { BlockCard } from './won.js'

// The marquee that a power block would raise, left standing in the colour of an opponent who holds two
// of its cards: its bulbs lit round those two and out round the one they want.

const { dot, polyline } = fx

const RIM = { edge: 14.5, color: 12.5, face: 8.6 }
const BULB = { glow: 5.6, lit: 3.1, hot: 1.7, out: 2.7 }
const STUD = { rim: 7.4, boss: 3.6 }
// How many bulbs stand along a card's side, across the screen and down it.
const ACROSS = 6
const DOWN = 5

type NearBlock = { cards: (BlockCard & { held: boolean })[]; color: PyramidColor }

function nearBlocks(
    state: HydratedZarkCityGameState,
    viewer: number | undefined,
    layout: CardLayout,
    view: BoardView
): NearBlock[] {
    const cardOn = (space: Space, held: boolean) => {
        const at = screenCentre(layout, view, space)
        const cell = {
            x: Math.round(at.x / layout.pitch),
            y: Math.round(at.y / (layout.pitch * view.tilt))
        }
        return { at, cell, held }
    }
    return state.factions
        .filter(({ id }) => id !== viewer)
        .flatMap(({ id, color }) =>
            state.board.nearPowerBlocks(id).map(({ spaces, missing }) => ({
                cards: spaces.map((space) => cardOn(space, !sameSpace(space, missing))),
                color: asPyramidColor(color)
            }))
        )
}

// One card's length of a frame between two corners of the board's grid, its bulbs lit or out.
type Rail = { from: Point; to: Point; across: boolean; lit: boolean; color: PyramidColor }

const OUTWARD = [
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 }
] as const

const spotOf = ({ x, y }: Point) => `${Math.round(x)},${Math.round(y)}`

// The rails of every block, each once however many blocks it bounds, and lit if any of them lights it.
function railsOf(blocks: readonly NearBlock[], pitch: number, view: BoardView): Rail[] {
    const half = { x: pitch / 2, y: (pitch * view.tilt) / 2 }
    const rails = new Map<string, Rail>()
    for (const { cards, color } of blocks) {
        const inBlock = (x: number, y: number) =>
            cards.some(({ cell }) => cell.x === x && cell.y === y)
        for (const { at, cell, held } of cards) {
            for (const out of OUTWARD) {
                if (inBlock(cell.x + out.x, cell.y + out.y)) continue
                const across = out.x === 0
                const end = (way: number): Point => ({
                    x: at.x + half.x * (across ? way : out.x),
                    y: at.y + half.y * (across ? out.y : way)
                })
                const [from, to] = [end(-1), end(1)]
                const place = `${spotOf(from)} ${spotOf(to)}`
                const lit = held || (rails.get(place)?.lit ?? false)
                rails.set(place, { from, to, across, lit, color })
            }
        }
    }
    return [...rails.values()]
}

// Where the rails turn or meet, rather than run straight on.
function studsOf(rails: readonly Rail[]): (Point & { color: PyramidColor })[] {
    const ends = new Map<string, { at: Point; rails: Rail[] }>()
    for (const rail of rails) {
        for (const at of [rail.from, rail.to]) {
            const met = ends.get(spotOf(at))
            if (met) met.rails.push(rail)
            else ends.set(spotOf(at), { at, rails: [rail] })
        }
    }
    return [...ends.values()].flatMap(({ at, rails }) => {
        const [first] = rails
        const straight = rails.length === 2 && rails.every(({ across }) => across === first?.across)
        return first && !straight ? [{ ...at, color: first.color }] : []
    })
}

function bulbsAlong({ from, to, across }: Rail): Point[] {
    const count = across ? ACROSS : DOWN
    return Array.from({ length: count }, (_, index) => {
        const share = (2 * index + 1) / (2 * count)
        return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
    })
}

// Every such block on the board for its viewer, their frames joined into one where they touch.
export function nearWinFrames(
    state: HydratedZarkCityGameState,
    viewer: number | undefined,
    layout: CardLayout,
    view: BoardView
): StillInk[] {
    const rails = railsOf(nearBlocks(state, viewer, layout, view), layout.pitch, view)
    const studs = studsOf(rails)
    const colors = [...new Set(rails.map(({ color }) => color))]
    const lines = (of: readonly Rail[]) => of.map(({ from, to }) => polyline([from, to])).join('')
    const discs = (of: readonly Point[], radius: number) =>
        of.map(({ x, y }) => dot(x, y, radius)).join('')
    const bulbs = (lit: boolean, radius: number) =>
        discs(rails.filter((rail) => rail.lit === lit).flatMap(bulbsAlong), radius)
    const drawn = (ink: Ink, d: string): StillInk => ({ ink, d, opacity: 1 })
    return [
        drawn({ stroke: NIGHT.edge, width: RIM.edge }, lines(rails)),
        ...colors.map((color) =>
            drawn(
                { stroke: plasticColor(color, 'body'), width: RIM.color },
                lines(rails.filter((rail) => rail.color === color))
            )
        ),
        drawn({ stroke: NIGHT.deep, width: RIM.face }, lines(rails)),
        ...colors.map((color) =>
            drawn(
                { fill: plasticColor(color, 'body'), stroke: NIGHT.edge, width: 1.2 },
                discs(
                    studs.filter((stud) => stud.color === color),
                    STUD.rim
                )
            )
        ),
        drawn({ fill: NIGHT.deep }, discs(studs, STUD.boss)),
        drawn({ fill: '#4d4459', stroke: NIGHT.edge, width: 0.7 }, bulbs(false, BULB.out)),
        drawn({ fill: 'rgba(255, 205, 90, 0.35)' }, bulbs(true, BULB.glow)),
        drawn({ fill: '#ffcf4a' }, bulbs(true, BULB.lit)),
        drawn({ fill: '#fffdf0' }, bulbs(true, BULB.hot))
    ].filter(({ d }) => d !== '')
}
