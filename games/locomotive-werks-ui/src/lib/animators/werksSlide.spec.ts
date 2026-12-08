import { describe, expect, it } from 'vitest'
import type { WerksMove } from '$lib/model/session.svelte.js'
import {
    WERKS_SLIDE_MS,
    WerksSlideAnimator,
    columnShifts,
    type SlideBoard,
    type SlideHost,
    type SlidingWerk
} from './werksSlide.js'

// The seat columns' spacing as the board measures it.
const STEP = 82

const BEFORE = ['rhys', 'ann', 'tovah', 'dana']
const AFTER = ['rhys', 'dana', 'ann', 'tovah']

type Played = { player: string; keyframes: Keyframe[]; options: KeyframeAnimationOptions }

// Werk wrappers that record the animations started on them, and whether each was cancelled.
function boardOf(players: string[]) {
    const played: Played[] = []
    const cancelled: string[] = []
    const werks: SlidingWerk[] = players.map((player) => ({
        dataset: { player },
        animate(keyframes, options) {
            played.push({ player, keyframes, options })
            return { cancel: () => cancelled.push(player) }
        }
    }))
    const board: SlideBoard = { querySelectorAll: () => werks, columnStep: () => STEP }
    return { board, played, cancelled }
}

function hostOf() {
    let listener: ((move: WerksMove) => void) | undefined
    const host: SlideHost = {
        addWerksMoveListener: (added) => (listener = added),
        removeWerksMoveListener: (removed) => {
            if (listener === removed) listener = undefined
        }
    }
    return { host, press: (move: WerksMove) => listener?.(move), listening: () => !!listener }
}

describe('columnShifts', () => {
    it('counts the columns each player moves to the new Player Order, leaving out those who stay', () => {
        expect(columnShifts(BEFORE, AFTER)).toEqual(
            new Map([
                ['ann', 1],
                ['tovah', 1],
                ['dana', -2]
            ])
        )
        expect(columnShifts(AFTER, AFTER).size).toBe(0)
    })
})

describe('the werks slide', () => {
    it('slides each moving werk from its old column to its new one in half a second', () => {
        const { host, press } = hostOf()
        const { board, played } = boardOf(['rhys', 'dana', 'dana', 'ann', 'tovah'])
        new WerksSlideAnimator(host, board, () => false).register()
        press({ from: BEFORE, to: AFTER })
        expect(played.map(({ player, keyframes }) => [player, keyframes])).toEqual([
            ['dana', [{ transform: `translate(${2 * STEP}px, 0px)` }, { transform: 'none' }]],
            ['dana', [{ transform: `translate(${2 * STEP}px, 0px)` }, { transform: 'none' }]],
            ['ann', [{ transform: `translate(${-STEP}px, 0px)` }, { transform: 'none' }]],
            ['tovah', [{ transform: `translate(${-STEP}px, 0px)` }, { transform: 'none' }]]
        ])
        expect(played.every(({ options }) => options.duration === WERKS_SLIDE_MS)).toBe(true)
        expect(WERKS_SLIDE_MS).toBe(500)
    })

    it('jumps with reduced motion', () => {
        const { host, press } = hostOf()
        const { board, played } = boardOf(['rhys', 'dana', 'ann', 'tovah'])
        new WerksSlideAnimator(host, board, () => true).register()
        press({ from: BEFORE, to: AFTER })
        expect(played).toEqual([])
    })

    it('does not slide on a phone, where the werks sit in no columns', () => {
        const { host, press } = hostOf()
        const { board, played } = boardOf(['rhys', 'dana', 'ann', 'tovah'])
        new WerksSlideAnimator(host, { ...board, columnStep: () => 0 }, () => false).register()
        press({ from: BEFORE, to: AFTER })
        expect(played).toEqual([])
    })

    it('cuts a slide short when another starts, and on teardown stops and stops listening', () => {
        const { host, press, listening } = hostOf()
        const { board, cancelled } = boardOf(['dana'])
        const slide = new WerksSlideAnimator(host, board, () => false)
        slide.register()
        press({ from: BEFORE, to: AFTER })
        press({ from: AFTER, to: BEFORE })
        expect(cancelled).toEqual(['dana'])
        slide.unregister()
        expect(cancelled).toEqual(['dana', 'dana'])
        expect(listening()).toBe(false)
    })
})
