import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import { ActionType, type ActionCardKind } from '@tabletop/feudum'
import {
    fanRightOf,
    handGeometry,
    PouchColumn,
    PouchGap,
    type HandShape
} from '$lib/utils/handLayout.js'
import {
    CloseAt,
    CloseSeconds,
    DropAt,
    HandAnimator,
    KingFadeSeconds,
    closedPose,
    onCard,
    setMargin,
    type HandNow,
    type HandPiece,
    type MeasuredPiece
} from './handAnimator.svelte.js'

/** GSAP writes a plain object's own properties: the tween's target is the piece itself. */
class FakePiece implements HandPiece {
    x?: number
    y?: number
    rotation?: number
    scale?: number
    opacity?: number
    pointerEvents?: string
    marginTop?: number
    readonly written = new Map<string, string>()
    constructor(transform = '') {
        if (transform) {
            this.written.set('transform', transform)
        }
    }
    readonly style = {
        getPropertyValue: (name: string) => this.written.get(name) ?? '',
        setProperty: (name: string, value: string) => {
            this.written.set(name, value)
        },
        removeProperty: (name: string) => {
            this.written.delete(name)
            return ''
        }
    }
}

const Kinds: ActionCardKind[] = ['influence', 'improve', 'explore', 'harvest', 'tax', 'conquer']
const Picked: ActionCardKind[] = ['explore', 'tax', 'conquer', 'improve']
const Desk: HandShape = { carousel: false, width: 1200, drafting: true }

function finalise(playerId: string): GameAction {
    const move = { type: ActionType.FinaliseHand, revealsInfo: true, cards: Picked }
    return { id: 'f', gameId: 'g', source: ActionSource.User, playerId, ...move }
}

function rig(shape: HandShape = Desk, reduced = false, kingRoom = 0) {
    const animator = new HandAnimator(() => reduced)
    const slots = new Map(Kinds.map((kind) => [kind, new FakePiece('translate(1px, 2px)')]))
    const king = new FakePiece()
    const box = new FakePiece()
    const now: HandNow = {
        shape,
        kinds: Kinds,
        picked: Picked,
        focus: 2,
        kingRoom,
        underView: true,
        tall: 200,
        least: 0
    }
    for (const [kind, slot] of slots) {
        animator.slot(kind)(slot)
    }
    animator.king(king)
    animator.hand(() => now)(box)
    return { animator, slots, king, box, now }
}

describe('Contract, Animation plan: the seat finalises its hand', () => {
    it('the king fades from the start, over 0.25 s, and takes no press', () => {
        const { animator, king } = rig()
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context
        })
        context.actionTimeline.pause()
        context.actionTimeline.seek(0.001)
        expect(king.pointerEvents).toBe('none')
        context.actionTimeline.seek(KingFadeSeconds / 2)
        expect(king.opacity).toBeGreaterThan(0)
        expect(king.opacity).toBeLessThan(1)
        context.actionTimeline.seek(KingFadeSeconds)
        expect(king.opacity).toBe(0)
    })

    it('the cards not picked drop away; nothing else turns or grows', () => {
        const { animator, slots, now } = rig()
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context
        })
        const from = handGeometry(Desk, Kinds.length, now.focus, (at) => Picked.includes(Kinds[at]))
        context.actionTimeline.pause()
        context.actionTimeline.progress(1)
        for (const [at, kind] of Kinds.entries()) {
            if (Picked.includes(kind)) continue
            const slot = slots.get(kind)
            expect(slot?.x).toBeCloseTo(from.places[at].x, 5)
            expect(slot?.y).toBeGreaterThan(from.places[at].y + from.rowHeight)
            expect(slot?.rotation).toBeCloseTo(from.places[at].rotate, 5)
            expect(slot?.scale).toBe(1)
        }
    })

    it('the picks close up in card order to where the set hand draws them, as wide as it draws them', () => {
        const { animator, slots, now } = rig()
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context
        })
        const isPicked = (at: number) => Picked.includes(Kinds[at])
        const from = handGeometry(Desk, Kinds.length, now.focus, isPicked)
        const kept = Kinds.filter((kind) => Picked.includes(kind))
        const to = handGeometry({ ...Desk, drafting: false }, kept.length, 1, () => false)
        context.actionTimeline.pause()
        // The whole of it, before the timeline lets its finished tweens go.
        expect(context.actionTimeline.duration()).toBeCloseTo(CloseAt + CloseSeconds, 5)
        context.actionTimeline.seek(CloseAt)
        const startOf = (kind: ActionCardKind) => from.places[Kinds.indexOf(kind)]
        expect(slots.get('tax')?.x).toBeCloseTo(startOf('tax').x, 5)
        context.actionTimeline.seek(CloseAt + CloseSeconds)
        for (const [at, kind] of kept.entries()) {
            const pose = closedPose(
                to.places[at],
                { from: from.cardWidth, to: to.cardWidth },
                { from: from.cardHeight, to: to.cardHeight },
                from.rowHeight - to.rowHeight + to.top - from.top
            )
            const slot = slots.get(kind)
            expect(slot?.x).toBeCloseTo(pose.x, 5)
            expect(slot?.y).toBeCloseTo(pose.y, 5)
            expect(slot?.scale).toBeCloseTo(
                (to.places[at].scale * to.cardWidth) / from.cardWidth,
                5
            )
        }
        const xs = kept.map((kind) => slots.get(kind)?.x ?? 0)
        expect(xs).toEqual([...xs].sort((a, b) => a - b))
        expect(DropAt).toBeLessThan(CloseAt)
    })

    it('a card drawn at its old width, scaled, looks as the set hand will draw it', () => {
        const pose = closedPose(
            { x: 10, y: 4, rotate: 2, scale: 1, shade: 0, z: 0 },
            { from: 100, to: 80 },
            { from: 160, to: 128 },
            30
        )
        expect(pose).toEqual({ x: 10, y: 4 - 16 + 30, rotation: 2, scale: 0.8 })
    })

    it("another seat's finalise, a step without an Action, or reduced motion moves nothing", () => {
        for (const [action, reduced] of [
            [finalise('them'), false],
            [undefined, false],
            [finalise('me'), true]
        ] as const) {
            const { animator } = rig(Desk, reduced)
            const context = new AnimationContext()
            animator.onGameStateChange({ action, viewerId: 'me', animationContext: context })
            expect(context.actionTimeline.duration()).toBe(0)
        }
    })

    it('the timeline holds the hand as it took it until the state swaps, and no press slide is left on', () => {
        const { animator, now } = rig()
        animator.pressed()
        expect(animator.slides).toBe(true)
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context
        })
        expect(animator.held).toBe(now)
        expect(animator.slides).toBe(false)
        animator.settle()
        expect(animator.held).toBeUndefined()
        expect(animator.slides).toBe(false)
        animator.pressed()
        expect(animator.slides).toBe(true)
    })

    it('no transition is on a card as the timeline first places it, nor until the state swaps', () => {
        const { animator, slots } = rig()
        const onAsPlaced: string[] = []
        for (const slot of slots.values()) {
            Object.defineProperty(slot, 'x', {
                set: () => onAsPlaced.push(slot.style.getPropertyValue('transition'))
            })
        }
        animator.pressed()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: new AnimationContext()
        })
        expect(onAsPlaced.length).toBeGreaterThanOrEqual(slots.size)
        expect(new Set(onAsPlaced)).toEqual(new Set(['none']))
        animator.settle()
        for (const slot of slots.values()) {
            expect(slot.style.getPropertyValue('transition')).toBe('')
        }
    })

    it("with reduced motion the hand is set where it rests: nothing held, no press slide; another seat's leaves both", () => {
        const reduced = rig(Desk, true).animator
        reduced.pressed()
        reduced.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: new AnimationContext()
        })
        expect(reduced.held).toBeUndefined()
        expect(reduced.slides).toBe(false)
        const other = rig().animator
        other.pressed()
        other.onGameStateChange({
            action: finalise('them'),
            viewerId: 'me',
            animationContext: new AnimationContext()
        })
        expect(other.held).toBeUndefined()
        expect(other.slides).toBe(true)
    })

    it('settle gives each piece back the transform the hand wrote, and the king his opacity', () => {
        const { animator, slots, king } = rig()
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context
        })
        context.actionTimeline.progress(1)
        for (const slot of slots.values()) {
            slot.style.setProperty('transform', 'translate(9px, 9px)')
        }
        king.style.setProperty('opacity', '0')
        animator.settle()
        for (const slot of slots.values()) {
            expect(slot.style.getPropertyValue('transform')).toBe('translate(1px, 2px)')
        }
        expect(king.style.getPropertyValue('opacity')).toBe('')
    })

    function finalised(animator: HandAnimator, seconds: number, passes = false) {
        const context = new AnimationContext()
        animator.onGameStateChange({
            action: finalise('me'),
            viewerId: 'me',
            animationContext: context,
            passes
        })
        context.actionTimeline.pause()
        context.actionTimeline.seek(seconds)
        return context.actionTimeline
    }
    const geometries = (shape: HandShape) => ({
        from: handGeometry(shape, Kinds.length, 2, (at) => Picked.includes(Kinds[at])),
        to: handGeometry({ ...shape, drafting: false }, Picked.length, 0, () => false)
    })

    it('the view takes the room the hand gives up as the picks close, all of it before the state swaps', () => {
        const { animator, box, now } = rig()
        const { from, to } = geometries(Desk)
        const end = setMargin(now, from, to)
        expect(now.tall + end).toBeCloseTo(
            now.tall - from.rowHeight + to.rowHeight - to.overView,
            5
        )
        const timeline = finalised(animator, CloseAt)
        expect(box.marginTop).toBeCloseTo(-from.overView, 5)
        timeline.seek(CloseAt + CloseSeconds / 2)
        expect(box.marginTop).toBeLessThan(-from.overView)
        expect(box.marginTop).toBeGreaterThan(end)
        timeline.seek(CloseAt + CloseSeconds)
        expect(box.marginTop).toBeCloseTo(end, 5)
    })

    it("held sideways the king's room goes at once, and the cards and the dots come over it by transform", () => {
        const sideways: HandShape = { carousel: true, hold: 'sideways', width: 480, drafting: true }
        const { animator, slots, now } = rig(sideways, false, 152)
        const line = new FakePiece()
        const dots = new FakePiece()
        line.style.setProperty('margin-right', '152px')
        animator.kingRoom(line)
        animator.handDots(dots)
        const { from } = geometries(sideways)
        const timeline = finalised(animator, 0)
        expect(line.style.getPropertyValue('margin-right')).toBe('0px')
        for (const [index, kind] of now.kinds.entries()) {
            expect(slots.get(kind)?.x).toBeCloseTo(from.places[index].x - 76, 5)
        }
        expect(dots.x).toBeCloseTo(-76, 5)
        timeline.seek(CloseAt + CloseSeconds)
        expect(dots.x).toBeCloseTo(0, 5)
        animator.settle()
        expect(line.style.getPropertyValue('margin-right')).toBe('152px')
    })

    it('held sideways no clip is animated as the hand closes', () => {
        const sideways: HandShape = { carousel: true, hold: 'sideways', width: 480, drafting: true }
        const { animator } = rig(sideways, false, 152)
        animator.handRow(pieceAt(240, 100, 480))
        const animated = finalised(animator, 0)
            .getChildren(true, true, false)
            .flatMap((one: { readonly vars: object }) => Object.keys(one.vars))
        expect(animated).toContain('x')
        expect(animated).not.toContain('clipPath')
    })

    it("held sideways the cut edge gives the king's room to the cards by transform, and the cards stay", () => {
        const sideways: HandShape = { carousel: true, hold: 'sideways', width: 480, drafting: true }
        const { animator } = rig(sideways, false, 152)
        const [cut, uncut] = [new FakePiece(), new FakePiece()]
        animator.cut(cut)
        animator.uncut(uncut)
        const timeline = finalised(animator, 0)
        expect([cut.x, uncut.x]).toEqual([-152, 152])
        for (const share of [0.25, 0.5, 0.75, 1]) {
            timeline.seek(CloseAt + CloseSeconds * share)
            expect((cut.x ?? Number.NaN) + (uncut.x ?? Number.NaN)).toBeCloseTo(0, 5)
        }
        expect(cut.x).toBeCloseTo(0, 5)
        animator.settle()
        expect([...cut.written, ...uncut.written]).toEqual([])
    })

    it("on one screen for all seats the view keeps its room for the next seat's hand", () => {
        const { animator, box } = rig()
        finalised(animator, CloseAt + CloseSeconds, true)
        expect(box.marginTop).toBeUndefined()
    })

    it("a phone's hand stands as tall set as drafting: its place gives nothing up", () => {
        const { animator, box } = rig({
            carousel: true,
            hold: 'upright',
            width: 330,
            drafting: true
        })
        finalised(animator, CloseAt + CloseSeconds)
        expect(box.marginTop).toBeUndefined()
    })

    it('a place never gives up more than its least height', () => {
        const { now } = rig()
        const { from, to } = geometries(Desk)
        expect(setMargin({ ...now, least: now.tall }, from, to)).toBeCloseTo(-to.overView, 5)
    })

    function pieceAt(
        x: number,
        y: number,
        width: number,
        height = width
    ): MeasuredPiece & FakePiece {
        return Object.assign(new FakePiece(), {
            getBoundingClientRect: () => ({
                left: x - width / 2,
                right: x + width / 2,
                top: y - height / 2,
                bottom: y + height / 2
            })
        })
    }

    it('the sulfur by the pouch drops away, and the disc comes to its place right of the picks', () => {
        const { animator } = rig()
        const { from, to } = geometries(Desk)
        animator.handRow(pieceAt(600, 500, 1200, from.rowHeight))
        const pouch = pieceAt(1100, 480, PouchColumn)
        const sulfur = new FakePiece()
        animator.handSide(pouch)
        animator.pouch(pouch)
        animator.sulfur(sulfur)
        finalised(animator, CloseAt + CloseSeconds)
        const right = fanRightOf(to.places, to.cardWidth, to.cardHeight)
        expect(1100 + (pouch.x ?? NaN)).toBeCloseTo(600 + right + PouchGap + PouchColumn / 2, 5)
        const foot = 500 + from.rowHeight / 2
        expect(480 + (pouch.y ?? NaN)).toBeCloseTo(
            foot - to.rowHeight + to.top + to.cardHeight / 2,
            5
        )
        expect(sulfur.y).toBeGreaterThan(from.rowHeight)
        animator.settle()
        expect(pouch.style.getPropertyValue('transform')).toBe('')
    })

    it('a point on a turned, smaller card is found where the card, so drawn, shows it', () => {
        const pose = { x: 30, y: -12, rotation: 6, scale: 0.8 }
        const at = { x: 140, y: -60 }
        const local = onCard(at, pose)
        const turn = (pose.rotation * Math.PI) / 180
        expect(
            pose.x + pose.scale * (local.x * Math.cos(turn) - local.y * Math.sin(turn))
        ).toBeCloseTo(at.x, 5)
        expect(
            pose.y + pose.scale * (local.x * Math.sin(turn) + local.y * Math.cos(turn))
        ).toBeCloseTo(at.y, 5)
    })
})
