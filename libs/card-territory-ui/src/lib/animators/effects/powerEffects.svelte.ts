import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { gsap } from 'gsap'
import type { PyramidSize } from '@tabletop/card-territory'
import {
    drawPyramid,
    plasticColor,
    type PyramidColor,
    type PyramidPose
} from '../../board/pyramid.js'
import type { BoardView } from '../../board/view.js'
import { put } from '../svgPose.js'
import { TEMPO } from '../tempo.js'
import type { DrawnEffect, Ink, LayBack } from './drawnEffect.js'
import { beam, call, compel, echo, lanternLit, type MajorEffect, swap } from './majorEffects.js'
import { midpoint, round, seeded } from './shapes.js'
import {
    type Charge,
    charged,
    type Landing,
    pentacle,
    seal,
    splash,
    strike,
    type Strike,
    strikeLead,
    type Toss,
    trail,
    type Trail
} from './suitEffects.js'

// The flavour a move plays on the board: a suit's (suitEffects), a major's (majorEffects) or a
// title's own, drawn as plain shapes over the pieces it touches, with the ring each minion that acts
// flashes, and the shards of a pyramid shattered or the chips off one shrunk.

// The shards hold together a moment, cracked, before they burst apart.
const CRACK = 0.05 * TEMPO
const SHARDS = 0.62 * TEMPO

// How wide the board draws a flavour's card backs, before they are sized.
export const BACK_WIDTH = 140

export type { Outline } from './shapes.js'
export { type Charge, STRIKE } from './suitEffects.js'

// A pyramid as the board draws it, for the shards it breaks into.
export type Drawn = {
    at: Point
    color: PyramidColor
    size: PyramidSize
    pose: PyramidPose
    scale: number
}

export type PowerEffect =
    // A pyramid struck: shattered when destroyed, chipped when shrunk.
    | (Strike & { piece?: Drawn & { shatter: boolean } })
    | Trail
    | (Landing & { kind: 'splash' })
    | (Landing & { kind: 'seal' })
    | (Toss & { kind: 'pentacle' })
    | MajorEffect
    | DrawnEffect

function drawnOf(effect: PowerEffect): DrawnEffect {
    switch (effect.kind) {
        case 'strike':
            return strike(effect)
        case 'trail':
            return trail(effect)
        case 'splash':
            return splash(effect)
        case 'seal':
            return seal(effect)
        case 'pentacle':
            return pentacle(effect)
        case 'compel':
            return compel(effect)
        case 'beam':
            return beam(effect)
        case 'lantern':
            return lanternLit(effect)
        case 'echo':
            return echo(effect)
        case 'swap':
            return swap(effect)
        case 'call':
            return call(effect)
        case 'drawn':
            return effect
    }
}

// Everything a move plays at once: the rings its minions flash, its flavour, and a title's own
// besides.
export type Flavour = { effect?: PowerEffect; charges: Charge[]; extra?: DrawnEffect }

function playing({ effect, charges, extra }: Flavour): DrawnEffect[] {
    return [
        ...(charges.length > 0 ? [charged(charges)] : []),
        ...(effect ? [drawnOf(effect)] : []),
        ...(extra ? [extra] : [])
    ]
}

// How long the board waits before it moves for an effect: a sword flies, and the Hierophant's light
// comes down, before the pyramid under it changes.
export function leadOf(effect: PowerEffect | undefined): number {
    return effect ? (drawnOf(effect).lead ?? 0) : 0
}

// How much later a card that takes another's place sets off for an effect: a coin comes down between
// the two.
export function holdOf(effect: PowerEffect | undefined): number {
    return effect ? (drawnOf(effect).hold ?? 0) : 0
}

// A shard of a shattered pyramid, or a chip off a struck one: its points round its own middle,
// and where that middle starts.
export type Shard = { key: number; points: string; fill: string; x: number; y: number }

type Flight = {
    shard: Shard
    // Across and into the table, and up from it, in board units a second, as it is thrown.
    vx: number
    vy: number
    vz: number
    // How high it starts, and how fast it spins.
    z: number
    spin: number
    life: number
}

// Where an ink is drawn: under a card sliding in, on the table under the pyramids, or over them,
// behind the card backs or in front.
export type InkPlace = 'beneath' | 'under' | 'behind' | 'over'

export class PowerEffects {
    // Whether anything is drawn, and the shards and chips of the step about to play.
    drawn = $state(false)
    shards: Shard[] = $state([])
    // The card backs of the flavour about to play, and their nodes.
    backs: readonly { edge?: string }[] = $state([])
    private readonly backNodes = new Map<number, SVGGElement>()
    // The inks of all that plays, by number, and where each is drawn.
    inks: readonly { ink: Ink; index: number; place: InkPlace }[] = $state([])
    private readonly inkNodes = new Map<number, SVGPathElement>()
    private readonly shardNodes = new Map<number, SVGPolygonElement>()

    // A shard or chip, placed where it lies before it is thrown and hidden until then: the effect
    // is the only writer of its transform and opacity.
    shard({ key, x, y }: Shard): Attachment<SVGPolygonElement> {
        return (node) => {
            node.setAttribute('transform', `translate(${x} ${y})`)
            node.setAttribute('opacity', '0')
            this.shardNodes.set(key, node)
            return () => {
                if (this.shardNodes.get(key) === node) this.shardNodes.delete(key)
            }
        }
    }

    ink(index: number): Attachment<SVGPathElement> {
        return (node) => {
            this.inkNodes.set(index, node)
            return () => {
                if (this.inkNodes.get(index) === node) this.inkNodes.delete(index)
            }
        }
    }

    back(index: number): Attachment<SVGGElement> {
        return (node) => {
            node.setAttribute('opacity', '0')
            this.backNodes.set(index, node)
            return () => {
                if (this.backNodes.get(index) === node) this.backNodes.delete(index)
            }
        }
    }

    private readonly layBack: LayBack = (index, laid) => {
        const node = this.backNodes.get(index)
        if (!node) return
        put(node, 'opacity', laid ? (laid.opacity ?? 1) : 0)
        if (!laid) return
        const { x, y, width, turn } = laid
        put(
            node,
            'transform',
            `translate(${round(x)} ${round(y)}) rotate(${round(turn)}) scale(${(width / BACK_WIDTH).toFixed(3)})`
        )
    }

    // Draws the inks for an effect about to play, and the shards it throws, before the board draws
    // its next frame.
    show(flavour: Flavour, view: BoardView) {
        this.drawn = true
        const { effect } = flavour
        const flavours = playing(flavour)
        this.backs = flavours.flatMap(({ backs }) => backs ?? [])
        this.inks = flavours
            .flatMap(({ inks, backsAt = Infinity }) =>
                inks.map((ink, own) => ({ ink, over: own >= backsAt }))
            )
            .map(({ ink, over }, index) => ({
                ink,
                index,
                place: ink.beneath ? 'beneath' : ink.under ? 'under' : over ? 'over' : 'behind'
            }))
        const piece = effect?.kind === 'strike' ? effect.piece : undefined
        this.shards = !piece ? [] : piece.shatter ? shardsOf(piece, view) : chipsOf(piece, view)
    }

    clear() {
        this.drawn = false
        this.shards = []
        this.backs = []
        this.inks = []
    }

    // Puts what `show` drew on `timeline` from 0.
    play(timeline: gsap.core.Timeline, flavour: Flavour, view: BoardView) {
        const { effect } = flavour
        // Each flavour draws its own inks and lays its own backs, numbered on from those before it.
        let inksBefore = 0
        let backsBefore = 0
        const flavours = playing(flavour).map((each) => {
            const firstInk = inksBefore
            const firstBack = backsBefore
            inksBefore += each.inks.length
            backsBefore += each.backs?.length ?? 0
            const lay: LayBack = (index, laid) => this.layBack(firstBack + index, laid)
            return {
                length: each.length,
                frame: (t: number) =>
                    each.draw(
                        t,
                        (ink, d, opacity = 1, width) => {
                            const node = this.inkNodes.get(firstInk + ink)
                            if (!node) return
                            put(node, 'd', opacity > 0 ? d : '')
                            put(node, 'opacity', Math.max(0, Math.min(1, opacity)))
                            if (width !== undefined) put(node, 'stroke-width', width)
                        },
                        view,
                        lay
                    )
            }
        })
        const struck = effect?.kind === 'strike' ? effect : undefined
        const flights = struck ? this.flightsOf(struck) : []
        if (struck && flights.length > 0) {
            const lead = strikeLead(struck)
            flavours.push({
                length: lead + SHARDS,
                frame: (t) => this.throwShards(struck, flights, t - lead, view)
            })
        }
        const length = Math.max(0, ...flavours.map(({ length }) => length))
        const clock = { t: 0 }
        const frame = () => {
            for (const each of flavours) each.frame(clock.t)
        }
        timeline.to(
            clock,
            {
                t: length,
                duration: length,
                ease: 'none',
                onStart: frame,
                onUpdate: frame,
                onComplete: () => this.clear()
            },
            0
        )
    }

    private flightsOf(effect: Extract<PowerEffect, { kind: 'strike' }>): Flight[] {
        const piece = effect.piece
        if (!piece) return []
        const random = seeded(this.shards.length * 7919 + Math.round(piece.at.x * 13))
        return this.shards.map((shard) => {
            // Away from the middle of the pyramid, and up.
            const dx = shard.x - effect.base.x
            const away = Math.sign(dx || random() - 0.5)
            const strength = piece.shatter ? 1 : 0.8
            return {
                shard,
                vx: strength * (away * (50 + 130 * random()) + dx * 2.2),
                vy: strength * (random() - 0.5) * 120,
                vz: strength * (110 + 170 * random()),
                z: Math.max(0, effect.base.y - shard.y),
                spin: (random() - 0.5) * 1100,
                life: SHARDS * (0.75 + 0.25 * random())
            }
        })
    }

    private throwShards(
        effect: Extract<PowerEffect, { kind: 'strike' }>,
        flights: Flight[],
        after: number,
        view: BoardView
    ) {
        // Shards and chips thrown off as it lands, falling to the table and sliding to rest.
        for (const flight of flights) {
            const node = this.shardNodes.get(flight.shard.key)
            if (!node) continue
            if (after <= 0) {
                put(node, 'opacity', 0)
                continue
            }
            // Cracked in place a moment, then thrown.
            if (after < CRACK) {
                const shake = (flight.shard.key % 2 ? 1 : -1) * 0.8
                put(
                    node,
                    'transform',
                    `translate(${round(flight.shard.x + shake)} ${round(flight.shard.y)})`
                )
                put(node, 'opacity', 1)
                continue
            }
            const s = after - CRACK
            const g = 1100
            const lands = (flight.vz + Math.sqrt(flight.vz ** 2 + 2 * g * flight.z)) / g
            const z = s < lands ? flight.z + flight.vz * s - 0.5 * g * s * s : 0
            // Across the table it slows, quickly once it lands.
            const slow = 2.4
            const glide = (time: number) => (1 - Math.exp(-slow * time)) / slow
            const travel = s < lands ? glide(s) : glide(lands) + glide(s - lands) * 0.35
            const x = flight.shard.x + flight.vx * travel
            const y = effect.base.y + flight.vy * travel * view.tilt - z * view.rise
            const spun = flight.spin * (s < lands ? s : lands + (s - lands) * 0.2)
            const fade = Math.max(0, Math.min(1, (flight.life - s) / (flight.life * 0.35)))
            put(
                node,
                'transform',
                `translate(${round(x)} ${round(y)}) rotate(${round(spun)}) scale(${round(0.95 - 0.25 * (s / flight.life))})`
            )
            put(node, 'opacity', round(fade))
        }
    }
}

// A pyramid's faces, broken into shards: each face split at its middle and the middles of its
// sides into four, and the lit faces' shards in their own shade.
function shardsOf(piece: Drawn, view: BoardView): Shard[] {
    const drawing = drawPyramid(view, piece.color, piece.size, piece.pose)
    const shards: Shard[] = []
    let key = 0
    for (const face of drawing.faces) {
        const corners = face.points.split(' ').map((pair) => {
            const [x, y] = pair.split(',').map(Number)
            return { x: (x ?? 0) * piece.scale, y: (y ?? 0) * piece.scale }
        })
        const [a, b, c] = corners
        if (!a || !b || !c) continue
        const ab = midpoint(a, b)
        const bc = midpoint(b, c)
        const ca = midpoint(c, a)
        const pieces = [
            [a, ab, ca],
            [ab, b, bc],
            [ca, bc, c],
            [ab, bc, ca]
        ]
        for (const triangle of pieces) {
            const middle = {
                x: (triangle[0]!.x + triangle[1]!.x + triangle[2]!.x) / 3,
                y: (triangle[0]!.y + triangle[1]!.y + triangle[2]!.y) / 3
            }
            shards.push({
                key: key++,
                points: triangle
                    .map((point) => `${round(point.x - middle.x)},${round(point.y - middle.y)}`)
                    .join(' '),
                fill: face.facing ? face.fill : plasticColor(piece.color, 'deep'),
                x: piece.at.x + middle.x,
                y: piece.at.y + middle.y
            })
        }
    }
    return shards
}

// Chips off a pyramid struck but not destroyed: a few of its shards, small, from the faces
// turned to the viewer.
function chipsOf(piece: Drawn, view: BoardView): Shard[] {
    const lit = shardsOf(piece, view).filter((_, index) => index % 3 === 1)
    return lit.slice(-6).map((shard, key) => ({
        ...shard,
        key,
        points: shard.points
            .split(' ')
            .map((pair) =>
                pair
                    .split(',')
                    .map((value) => round(Number(value) * 0.7))
                    .join(',')
            )
            .join(' ')
    }))
}
