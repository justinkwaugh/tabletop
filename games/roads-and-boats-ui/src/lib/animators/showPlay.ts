import { gsap } from 'gsap'
import type { Point } from '$lib/map/geometry.js'
import { CONFETTI } from './confetti.js'
import { Drive } from './drive.js'
import {
    SHOW_KEYS,
    WALL_HEIGHT,
    POINTER,
    hangsAt,
    homeKey,
    signKey,
    type Exhibition
} from './exhibition.js'
import type { NodePose } from './pose.js'

type Timeline = gsap.core.Timeline
type Found = { readonly node: SVGGElement; readonly pose: NodePose }
type Find = (key: string, center?: Point) => Found | undefined
type Play = { readonly show: Exhibition; readonly find: Find; readonly timeline: Timeline }

const ORIGIN: Point = { x: 0, y: 0 }

// Seconds, from the caravan's arrival.
const HOP = { height: 16, takes: 0.1 }
const RISE = { after: 0.08, takes: 0.32, from: 0.12 }
const HANG = { after: 0.26, every: 0.13, takes: 0.34, swings: 1.1 }
const SWING = { degrees: 13, fades: 4, beats: 13 }
const THROWN = { up: 96, down: -70 }
const VERDICT = { after: 0.18, falls: 0.17, gives: 0.06, back: 0.14 }
const CONFETTI_TIME = 1.15
const HOLD = { counts: 0.9, not: 1.1 }
const FOLD = { takes: 0.3, to: 0.1, fades: 0.07 }
const LEAVE = { takes: 0.24, fades: 0.1 }

export function playShow(
    show: Exhibition,
    { find, timeline, at, caravan }: { find: Find; timeline: Timeline; at: number; caravan: string }
) {
    const wall = find(SHOW_KEYS.wall, ORIGIN)
    const piece = find(caravan)
    if (!wall || !piece) return
    const play = { show, find, timeline }
    raise(play, wall, piece, at)
    hang(play, at)
    const hung = HANG.after + (show.works.length - 1) * HANG.every + HANG.takes
    const landed = at + hung + VERDICT.after + VERDICT.falls
    judge(play, wall, landed)
    if (show.counts) celebrate(play, landed)
    const over = landed + (show.counts ? HOLD.counts : HOLD.not)
    fold(play, wall, piece, over)
    if (show.counts) turnSign(play, over + FOLD.takes)
}

function appear(timeline: Timeline, { node }: Found, at: number, duration = 0.08) {
    timeline.fromTo(
        node,
        { opacity: 0 },
        { opacity: 1, duration, ease: 'none', immediateRender: true },
        at
    )
}

function raise({ show, timeline }: Play, wall: Found, piece: Found, at: number) {
    timeline.to(
        piece.pose,
        { y: `-=${HOP.height}`, duration: HOP.takes, ease: 'power2.out', yoyo: true, repeat: 1 },
        at
    )
    timeline.fromTo(
        wall.pose,
        { ...show.from, scale: RISE.from },
        {
            x: 0,
            y: 0,
            scale: 1,
            duration: RISE.takes,
            ease: 'back.out(1.5)',
            immediateRender: true
        },
        at + RISE.after
    )
    appear(timeline, wall, at + RISE.after)
}

function hang({ show, find, timeline }: Play, at: number) {
    for (const [index, good] of show.works.entries()) {
        const when = at + HANG.after + index * HANG.every
        const work = find(SHOW_KEYS.work(good), ORIGIN)
        if (!work) continue
        const reach = show.from.x - show.shift - hangsAt(index, show.works.length)
        timeline.fromTo(
            work.pose,
            { x: reach, scale: 0.3 },
            { x: 0, scale: 1, duration: HANG.takes, ease: 'power2.out', immediateRender: true },
            when
        )
        timeline.fromTo(
            work.pose,
            { y: show.isBelow ? THROWN.down : THROWN.up },
            { y: 0, duration: HANG.takes, ease: 'back.out(2.4)', immediateRender: true },
            when
        )
        appear(timeline, work, when)
        const frame = find(SHOW_KEYS.swing(good), ORIGIN)
        if (frame) swing(timeline, frame, reach > 0 ? 1 : -1, when + HANG.takes * 0.6)
    }
}

function swing(timeline: Timeline, { node }: Found, way: 1 | -1, at: number) {
    const swinging = new Drive((share) => {
        const slack = SWING.degrees * Math.exp(-SWING.fades * share)
        const angle = way * slack * Math.cos(share * SWING.beats)
        node.setAttribute('transform', `rotate(${angle.toFixed(2)})`)
    })
    timeline.fromTo(
        swinging,
        { share: 0 },
        { share: 1, duration: HANG.swings, ease: 'none', immediateRender: true },
        at
    )
}

function judge({ find, timeline }: Play, wall: Found, landed: number) {
    const award = find(SHOW_KEYS.award, ORIGIN)
    if (!award) return
    timeline.fromTo(
        award.pose,
        { scale: 2.4 },
        { scale: 1, duration: VERDICT.falls, ease: 'power2.in', immediateRender: true },
        landed - VERDICT.falls
    )
    appear(timeline, award, landed - VERDICT.falls)
    timeline.to(wall.pose, { scale: 0.96, duration: VERDICT.gives, ease: 'power1.out' }, landed)
    timeline.to(
        wall.pose,
        { scale: 1, duration: VERDICT.back, ease: 'back.out(2)' },
        landed + VERDICT.gives
    )
}

function fold({ show, timeline }: Play, wall: Found, piece: Found, at: number) {
    const { counts, isBelow, sign, from } = show
    const target = counts ? sign : from
    const middle = (WALL_HEIGHT / 2 + POINTER) * FOLD.to * (isBelow ? 1 : -1)
    const end = at + FOLD.takes
    timeline.to(
        wall.pose,
        {
            x: target.x,
            y: target.y - middle,
            scale: FOLD.to,
            duration: FOLD.takes,
            ease: 'power2.in'
        },
        at
    )
    timeline.to(wall.node, { opacity: 0, duration: FOLD.fades, ease: 'none' }, end - FOLD.fades)
    timeline.to(
        piece.pose,
        { scale: 0.3, duration: LEAVE.takes, ease: 'back.in(1.8)' },
        end - LEAVE.takes
    )
    timeline.to(piece.node, { opacity: 0, duration: LEAVE.fades, ease: 'none' }, end - LEAVE.fades)
}

function celebrate({ show, find, timeline }: Play, at: number) {
    const bits = CONFETTI.flatMap((bit, index) => {
        const found = find(SHOW_KEYS.confetti(index), ORIGIN)
        return found ? [{ ...bit, ...found }] : []
    })
    const fall = new Drive((share) => {
        const time = share * CONFETTI_TIME
        for (const { node, vx, vy, spin } of bits) {
            const x = vx * time * (1 - 0.3 * share)
            const y = vy * time + 330 * time * time
            node.setAttribute(
                'transform',
                `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(spin * time).toFixed(1)})`
            )
        }
    })
    timeline.fromTo(
        fall,
        { share: 0 },
        { share: 1, duration: CONFETTI_TIME, ease: 'none', immediateRender: true },
        at
    )
    for (const bit of bits) {
        appear(timeline, bit, at, 0.02)
        const { node } = bit
        timeline.to(node, { opacity: 0, duration: 0.3, ease: 'none' }, at + CONFETTI_TIME - 0.3)
    }
    const home = find(homeKey(show.hostId))
    if (home) {
        timeline.to(
            home.pose,
            { y: -20, duration: 0.13, ease: 'power2.out', yoyo: true, repeat: 5 },
            at
        )
    }
}

function turnSign({ show, find, timeline }: Play, at: number) {
    const before = find(SHOW_KEYS.sign)
    const after = find(signKey(show.hostId))
    if (!before || !after) return
    timeline.set(before.node, { opacity: 0 }, at)
    appear(timeline, after, at - 0.02, 0.02)
    timeline.fromTo(
        after.pose,
        { scale: 1.9 },
        { scale: 1, duration: 0.34, ease: 'back.out(2)', immediateRender: false },
        at
    )
}
