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

const ORIGIN: Point = { x: 0, y: 0 }

// Seconds, from the caravan's arrival.
const RISE = 0.32
const HANG = { after: 0.26, every: 0.13, takes: 0.34, swings: 1.1 }
const VERDICT = { after: 0.18, falls: 0.17, gives: 0.06, back: 0.14 }
const CONFETTI_TIME = 1.15
const HOLD = { counts: 0.9, not: 1.1 }
const FOLD = 0.3
const LEAVE = 0.24

export function playShow(
    show: Exhibition,
    { find, timeline, at, caravan }: { find: Find; timeline: Timeline; at: number; caravan: string }
) {
    const wall = find(SHOW_KEYS.wall, ORIGIN)
    const piece = find(caravan)
    if (!wall || !piece) return
    const appear = (found: Found, when: number) =>
        timeline.fromTo(
            found.node,
            { opacity: 0 },
            { opacity: 1, duration: 0.08, ease: 'none', immediateRender: true },
            when
        )

    timeline.to(
        piece.pose,
        { y: '-=16', duration: 0.1, ease: 'power2.out', yoyo: true, repeat: 1 },
        at
    )
    timeline.fromTo(
        wall.pose,
        { ...show.from, scale: 0.12 },
        { x: 0, y: 0, scale: 1, duration: RISE, ease: 'back.out(1.5)', immediateRender: true },
        at + 0.08
    )
    appear(wall, at + 0.08)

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
            { y: show.isBelow ? -70 : 96 },
            { y: 0, duration: HANG.takes, ease: 'back.out(2.4)', immediateRender: true },
            when
        )
        appear(work, when)
        const swing = find(SHOW_KEYS.swing(good), ORIGIN)
        if (!swing) continue
        const way = reach > 0 ? 1 : -1
        const swinging = new Drive((share) => {
            const angle = 13 * way * Math.exp(-4 * share) * Math.cos(share * 13)
            swing.node.setAttribute('transform', `rotate(${angle.toFixed(2)})`)
        })
        timeline.fromTo(
            swinging,
            { share: 0 },
            { share: 1, duration: HANG.swings, ease: 'none', immediateRender: true },
            when + HANG.takes * 0.6
        )
    }

    const hung = HANG.after + (show.works.length - 1) * HANG.every + HANG.takes
    const verdict = at + hung + VERDICT.after
    const award = find(SHOW_KEYS.award, ORIGIN)
    const landed = verdict + VERDICT.falls
    if (award) {
        timeline.fromTo(
            award.pose,
            { scale: 2.4 },
            { scale: 1, duration: VERDICT.falls, ease: 'power2.in', immediateRender: true },
            verdict
        )
        appear(award, verdict)
        timeline.to(wall.pose, { scale: 0.96, duration: VERDICT.gives, ease: 'power1.out' }, landed)
        timeline.to(
            wall.pose,
            { scale: 1, duration: VERDICT.back, ease: 'back.out(2)' },
            landed + VERDICT.gives
        )
    }
    if (show.counts) {
        celebrate(show, find, timeline, landed)
    }

    const over = landed + (show.counts ? HOLD.counts : HOLD.not)
    const bottom = show.isBelow ? 1 : -1
    timeline.to(
        wall.pose,
        {
            x: show.counts ? show.sign.x : show.from.x,
            y:
                (show.counts ? show.sign.y : show.from.y) -
                bottom * (WALL_HEIGHT / 2 + POINTER) * 0.1,
            scale: 0.1,
            duration: FOLD,
            ease: 'power2.in'
        },
        over
    )
    timeline.to(wall.node, { opacity: 0, duration: 0.07, ease: 'none' }, over + FOLD - 0.07)
    timeline.to(
        piece.pose,
        { scale: 0.3, duration: LEAVE, ease: 'back.in(1.8)' },
        over + FOLD - LEAVE
    )
    timeline.to(piece.node, { opacity: 0, duration: 0.1, ease: 'none' }, over + FOLD - 0.1)
    if (show.counts) turnSign(show, find, timeline, over + FOLD)
}

function celebrate(show: Exhibition, find: Find, timeline: Timeline, at: number) {
    const bits = CONFETTI.flatMap((bit, index) => {
        const found = find(SHOW_KEYS.confetti(index), ORIGIN)
        return found ? [{ ...bit, node: found.node }] : []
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
    for (const { node } of bits) {
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: 0.02, ease: 'none', immediateRender: true },
            at
        )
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

function turnSign({ hostId }: Exhibition, find: Find, timeline: Timeline, at: number) {
    const before = find(SHOW_KEYS.sign)
    const after = find(signKey(hostId))
    if (!before || !after) return
    timeline.set(before.node, { opacity: 0 }, at)
    timeline.fromTo(
        after.node,
        { opacity: 0 },
        { opacity: 1, duration: 0.02, ease: 'none', immediateRender: true },
        at - 0.02
    )
    timeline.fromTo(
        after.pose,
        { scale: 1.9 },
        { scale: 1, duration: 0.34, ease: 'back.out(2)', immediateRender: false },
        at
    )
}
