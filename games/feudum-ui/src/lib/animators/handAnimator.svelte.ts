import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction, Point } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { ActionType, type ActionCardKind } from '@tabletop/feudum'
import {
    AboveGap,
    focusOnceSet,
    handGeometry,
    PouchColumn,
    PouchGap,
    pouchSize,
    type CardPlace,
    type HandGeometry,
    type HandShape
} from '$lib/utils/handLayout.js'

export const KingFadeSeconds = 0.25
export const DropSeconds = 0.3
export const DropAt = 0.1
export const CloseSeconds = 0.35
export const CloseAt = 0.3
const Closing = { duration: CloseSeconds, ease: 'power2.inOut' }

export interface HandPiece {
    readonly style: Pick<CSSStyleDeclaration, 'getPropertyValue' | 'setProperty' | 'removeProperty'>
}

/** In px on the screen. */
export interface MeasuredPiece extends HandPiece {
    getBoundingClientRect(): Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
}

export interface HandNow {
    readonly shape: HandShape
    readonly kinds: readonly ActionCardKind[]
    readonly picked: readonly ActionCardKind[]
    readonly focus: number
    /** R-3.3 */
    readonly saltpeterOn?: ActionCardKind
    /** In px. */
    readonly kingRoom: number
    readonly underView: boolean
    /** In px. */
    readonly tall: number
    readonly least: number
}

export interface HandChange {
    readonly action?: GameAction
    readonly viewerId?: string
    readonly animationContext: AnimationContext
    readonly passes?: boolean
}

interface Pose {
    readonly x: number
    readonly y: number
    readonly rotation: number
    readonly scale: number
}

function poseOf({ x, y, rotate, scale }: CardPlace): Pose {
    return { x, y, rotation: rotate, scale }
}

export function closedPose(
    to: CardPlace,
    widths: { readonly from: number; readonly to: number },
    heights: { readonly from: number; readonly to: number },
    rowShift: number
): Pose {
    return {
        x: to.x,
        y: to.y + (heights.to - heights.from) / 2 + rowShift,
        rotation: to.rotate,
        scale: (to.scale * widths.to) / widths.from
    }
}

const closedPlace = (place: CardPlace, from: HandGeometry, to: HandGeometry): Pose =>
    closedPose(
        place,
        { from: from.cardWidth, to: to.cardWidth },
        { from: from.cardHeight, to: to.cardHeight },
        from.rowHeight - to.rowHeight + to.top - from.top
    )

export function onCard({ x, y }: Point, { x: dx, y: dy, rotation, scale }: Pose): Point {
    const turn = (-rotation * Math.PI) / 180
    const [across, down] = [x - dx, y - dy]
    return {
        x: (across * Math.cos(turn) - down * Math.sin(turn)) / scale,
        y: (across * Math.sin(turn) + down * Math.cos(turn)) / scale
    }
}

const overViewOf = ({ underView }: HandNow, geometry: HandGeometry) =>
    underView ? geometry.overView : 0

export function setMargin(now: HandNow, from: HandGeometry, to: HandGeometry): number {
    const tall = Math.max(now.least, now.tall - (from.rowHeight - to.rowHeight))
    return tall - now.tall - overViewOf(now, to)
}

/** docs/phone-rendering.md: the cards move by transform alone; only the small king fades. */
export class HandAnimator {
    private readonly slots = new Map<ActionCardKind, HandPiece>()
    private readonly kings = new Set<HandPiece>()
    private readonly sulfurs = new Set<HandPiece>()
    private readonly pouches = new Set<MeasuredPiece>()
    private readonly overCards = new Set<HandPiece>()
    private readonly moved = new Map<HandPiece, ReadonlyMap<string, string>>()
    private now: (() => HandNow) | undefined
    private readonly lines = new Set<HandPiece>()
    private readonly dots = new Set<HandPiece>()
    private readonly cuts = new Set<HandPiece>()
    private readonly uncuts = new Set<HandPiece>()
    private box: HandPiece | undefined
    private row: MeasuredPiece | undefined
    private side: MeasuredPiece | undefined

    held: HandNow | undefined = $state.raw()
    slides = $state(false)

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    pressed() {
        this.slides = true
    }

    readonly hand = (now: () => HandNow) => (box: HandPiece) => {
        this.now = now
        this.box = box
        return () => {
            if (this.now === now) {
                this.now = undefined
                this.box = undefined
            }
        }
    }

    readonly handRow = (row: MeasuredPiece) => {
        this.row = row
        return () => {
            if (this.row === row) {
                this.row = undefined
            }
        }
    }

    readonly handSide = (side: MeasuredPiece) => {
        this.side = side
        return () => {
            if (this.side === side) {
                this.side = undefined
            }
        }
    }

    /** R-3.3 */
    readonly pouchOverCard = (element: HandPiece) => this.among(this.overCards, element)

    readonly pouch = (element: MeasuredPiece) => this.among(this.pouches, element)

    readonly sulfur = (element: HandPiece) => this.among(this.sulfurs, element)

    readonly slot = (kind: ActionCardKind) => (element: HandPiece) => {
        this.slots.set(kind, element)
        return () => {
            if (this.slots.get(kind) === element) {
                this.slots.delete(kind)
            }
        }
    }

    readonly king = (element: HandPiece) => this.among(this.kings, element)

    readonly kingRoom = (element: HandPiece) => this.among(this.lines, element)

    readonly cut = (element: HandPiece) => this.among(this.cuts, element)

    readonly uncut = (element: HandPiece) => this.among(this.uncuts, element)

    readonly handDots = (element: HandPiece) => this.among(this.dots, element)

    private among<Piece>(pieces: Set<Piece>, element: Piece) {
        pieces.add(element)
        return () => {
            pieces.delete(element)
        }
    }

    onGameStateChange({ action, viewerId, animationContext, passes }: HandChange) {
        if (
            action?.type !== ActionType.FinaliseHand ||
            viewerId === undefined ||
            action.playerId !== viewerId
        ) {
            return
        }
        this.slides = false
        const now = this.reduced() ? undefined : this.now?.()
        if (!now) {
            return
        }
        this.held = now
        const timeline = animationContext.actionTimeline
        const kings = [...this.kings]
        if (kings.length > 0) {
            for (const king of kings) {
                this.keep(king, 'opacity', 'pointer-events')
            }
            timeline.set(kings, { pointerEvents: 'none' }, 0)
            timeline.fromTo(
                kings,
                { opacity: 1 },
                { opacity: 0, duration: KingFadeSeconds, ease: 'power1.out' },
                0
            )
        }

        const picked = (index: number) => now.picked.includes(now.kinds[index])
        const from = handGeometry(now.shape, now.kinds.length, now.focus, picked)
        const kept = now.kinds.filter((kind) => now.picked.includes(kind))
        const set = { ...now.shape, drafting: false }
        const keptFocus = focusOnceSet(kept, now.kinds[now.focus])
        const to = handGeometry(set, kept.length, keptFocus, () => false)

        const aside = passes ? 0 : -now.kingRoom / 2
        now.kinds.forEach((kind, index) => {
            const element = this.slots.get(kind)
            const place = from.places[index]
            if (!element || !place) {
                return
            }
            this.keep(element, 'transform', 'transition')
            // GSAP reads a card's style as it places it, which would start a slide still on.
            element.style.setProperty('transition', 'none')
            const start = poseOf(place)
            const at = kept.indexOf(kind)
            const target = to.places[at]
            if (at < 0 || !target) {
                timeline.fromTo(
                    element,
                    { ...start, x: start.x + aside },
                    { y: start.y + from.rowHeight + 40, duration: DropSeconds, ease: 'power2.in' },
                    DropAt
                )
                if (aside !== 0) {
                    timeline.to(element, { x: start.x, ...Closing }, CloseAt)
                }
                return
            }
            timeline.fromTo(
                element,
                { ...start, x: start.x + aside },
                { ...closedPlace(target, from, to), ...Closing },
                CloseAt
            )
        })
        const fifth = now.saltpeterOn && to.places[kept.indexOf(now.saltpeterOn)]
        this.closePouch(timeline, now, from, to, fifth)
        // R-3.1-H1 On one screen for all seats the next hand is as tall as this one was.
        if (!passes) {
            this.giveRoom(timeline, now, from, to)
        }
    }

    private closePouch(
        timeline: HandChange['animationContext']['actionTimeline'],
        now: HandNow,
        from: HandGeometry,
        to: HandGeometry,
        fifth: CardPlace | undefined
    ) {
        for (const sulfur of this.sulfurs) {
            this.keep(sulfur, 'transform')
            timeline.fromTo(
                sulfur,
                { y: 0 },
                { y: from.rowHeight + 40, duration: DropSeconds, ease: 'power2.in' },
                DropAt
            )
        }
        const row = this.row?.getBoundingClientRect()
        const side = this.side?.getBoundingClientRect()
        if (!row || !side) {
            return
        }
        const size = pouchSize(now.shape.hold)
        const middle = (row.left + row.right) / 2
        const beside = now.shape.carousel
            ? { x: side.right - size / 2, y: (side.top + side.bottom) / 2 }
            : {
                  x: middle + to.fanRight + PouchGap + PouchColumn / 2,
                  y: row.bottom - to.rowHeight + to.top + to.cardHeight / 2
              }
        for (const pouch of this.pouches) {
            const at = pouch.getBoundingClientRect()
            this.keep(pouch, 'transform')
            timeline.fromTo(
                pouch,
                { x: 0, y: 0 },
                {
                    x: beside.x - (at.left + at.right) / 2,
                    y: now.shape.carousel ? 0 : beside.y - (at.top + at.bottom) / 2,
                    ...Closing
                },
                CloseAt
            )
        }
        if (!fifth) {
            return
        }
        const pose = closedPlace(fifth, from, to)
        const foot = { x: middle, y: row.bottom - from.rowHeight + from.top + from.cardHeight }
        const local = onCard({ x: beside.x - foot.x, y: beside.y - foot.y }, pose)
        const over = -from.cardHeight - AboveGap - from.disc / 2
        for (const disc of this.overCards) {
            this.keep(disc, 'transform')
            timeline.fromTo(
                disc,
                { xPercent: -50, x: 0, y: 0, rotation: 0, scale: 1 },
                {
                    x: local.x,
                    y: local.y - over,
                    rotation: -pose.rotation,
                    scale: size / from.disc / pose.scale,
                    ...Closing
                },
                CloseAt
            )
        }
    }

    private giveRoom(
        timeline: HandChange['animationContext']['actionTimeline'],
        now: HandNow,
        from: HandGeometry,
        to: HandGeometry
    ) {
        if (now.kingRoom > 0) {
            for (const line of this.lines) {
                this.keep(line, 'margin-right')
                line.style.setProperty('margin-right', '0px')
            }
            for (const [pieces, x] of [
                [this.cuts, -now.kingRoom],
                [this.uncuts, now.kingRoom]
            ] as const) {
                for (const piece of pieces) {
                    this.keep(piece, 'transform')
                    timeline.fromTo(piece, { x }, { x: 0, ...Closing }, CloseAt)
                }
            }
            for (const dots of this.dots) {
                this.keep(dots, 'transform')
                timeline.fromTo(dots, { x: -now.kingRoom / 2 }, { x: 0, ...Closing }, CloseAt)
            }
        }
        const start = -overViewOf(now, from)
        const end = setMargin(now, from, to)
        if (!this.box || Math.abs(end - start) < 0.5) {
            return
        }
        this.keep(this.box, 'margin-top')
        timeline.fromTo(this.box, { marginTop: start }, { marginTop: end, ...Closing }, CloseAt)
    }

    private keep(element: HandPiece, ...properties: readonly string[]) {
        if (!this.moved.has(element)) {
            this.moved.set(
                element,
                new Map(properties.map((name) => [name, element.style.getPropertyValue(name)]))
            )
        }
    }

    /** One synchronous stroke before the new state: each piece is as the hand last drew it. */
    settle() {
        this.held = undefined
        for (const [element, before] of this.moved) {
            // GSAP writes these beside a transform it moves.
            for (const property of ['translate', 'rotate', 'scale']) {
                element.style.removeProperty(property)
            }
            for (const [property, value] of before) {
                if (value) {
                    element.style.setProperty(property, value)
                } else {
                    element.style.removeProperty(property)
                }
            }
        }
        this.moved.clear()
    }
}
