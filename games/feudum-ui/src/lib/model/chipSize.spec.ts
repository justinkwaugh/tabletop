import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { StackPitch } from '$lib/utils/boardGeometry.js'
import { sizedOffer } from './boardChrome.js'
import {
    chipOf,
    stackTarget,
    type BoardChip,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { chipBox, crossBox } from './chipPairs.js'
import { pressReach } from './chipPress.js'
import { chipSizesAt, sized } from './chipSize.js'
import { ChipPieceSize, chipLayout } from './spaceChips.js'

const Pilfer: BoardChip = { kind: 'role', label: 'Pilfer', tone: 'amber' }
const Here = { x: 0, y: 0 }
/**
 * The table whole on a phone, at rest, framed on a desk and on a phone, and zoomed all the way in.
 */
const Scales = [0.138, 0.37, 0.62, 0.95, 1]

describe('Contract, Pick conventions: a chip keeps its size on screen at any zoom', () => {
    it.each(Scales)('at %s px a board unit: 30 px tall on a desk, 44 px on a phone', (scale) => {
        const heightOf = (phone: boolean) =>
            chipLayout(sized(Pilfer, chipSizesAt(scale, phone).pressed)).height * scale
        expect(heightOf(false)).toBeCloseTo(30)
        expect(heightOf(true)).toBeCloseTo(44)
    })

    it.each(Scales)('at %s px a board unit: its cross is about 26 and 39 px across', (scale) => {
        const acrossOf = (phone: boolean) =>
            crossBox(chipSizesAt(scale, phone).pressed, Here).width * scale
        expect(Math.round(acrossOf(false))).toBe(26)
        expect(Math.round(acrossOf(true))).toBe(39)
    })

    it.each(Scales)(
        'at %s px a board unit: a large chip is never smaller than the rest',
        (scale) => {
            const large: BoardChip = { ...Pilfer, large: true }
            const { height } = chipLayout(sized(large, chipSizesAt(scale, true).pressed))
            expect(height * scale).toBeGreaterThanOrEqual(44 - 1e-9)
            expect(height).toBeGreaterThanOrEqual(68)
        }
    )

    it.each(Scales)('at %s px a board unit: a cost tab is 34 px tall at every width', (scale) => {
        const tab: BoardChip = { kind: 'cost', label: 'iron', tone: 'cost-tab' }
        const offer: BoardOffer = {
            targets: new Map([['space:space.forest.2', { role: 'lit', chip: tab }]]),
            dimsRest: true
        }
        for (const phone of [false, true]) {
            const drawn = chipOf(
                sizedOffer(offer, chipSizesAt(scale, phone)),
                'space:space.forest.2'
            )
            expect(drawn && chipLayout(drawn).height * scale).toBeCloseTo(34)
            expect(drawn?.size && 2 * drawn.size.press * scale).toBeCloseTo(44)
        }
    })

    it.each([0.37, 0.43, 0.5, 0.79, 1])(
        'R-4.3.2 at %s px a board unit: the tabs over a row of stacks stand apart, each round its whole disc',
        (scale) => {
            const none: BoardChip = {
                kind: 'gain',
                label: 'no vp',
                tone: 'cost-tab',
                art: [{ kind: 'badge', count: 0 }]
            }
            const stacks = (['desert', 'badlands', 'mountain'] as const).map(stackTarget)
            const offer: BoardOffer = {
                targets: new Map(stacks.map((target) => [target, { role: 'lit', chip: none }])),
                dimsRest: true
            }
            const drawn = sizedOffer(offer, chipSizesAt(scale, true))
            for (const target of stacks) {
                const chip = chipOf(drawn, target)
                assertExists(chip, 'Each stack has its tab')
                const { width, innerWidth, pieces } = chipLayout(chip)
                expect(width).toBeLessThan(StackPitch)
                // The disc and its dark rim, 1 of its own units each side.
                expect(innerWidth).toBeGreaterThan(ChipPieceSize + 2)
                expect(pieces[0].x).toBeCloseTo((innerWidth - ChipPieceSize) / 2)
                expect(chipLayout(chip).height * scale).toBeCloseTo(34)
            }
        }
    )

    it('with the guild boards drawn smaller than the map each keeps its size, on a board and off it', () => {
        const [map, boards] = [0.5036, 0.4]
        const offer: BoardOffer = {
            targets: new Map([
                ['space:space.desert.3', { role: 'lit', chip: Pilfer }],
                ['guild:monk', { role: 'lit', chip: Pilfer }]
            ]),
            dimsRest: true
        }
        const drawn = sizedOffer(offer, chipSizesAt(map, true), chipSizesAt(map * boards, true))
        const heightOf = (target: BoardTarget) => {
            const chip = chipOf(drawn, target)
            return chip && chipLayout(chip).height
        }
        expect((heightOf('space:space.desert.3') ?? 0) * map).toBeCloseTo(44)
        expect((heightOf('guild:monk') ?? 0) * map * boards).toBeCloseTo(44)
    })

    it('on a phone a cost tab shares the view as any chip that can be pressed does', () => {
        const { pressed, costTab } = chipSizesAt(0.8, true, true)
        expect(costTab).toMatchObject({ across: pressed.across, low: true })
    })

    it('on a phone a chip that only tells something stays 30 px tall; one to press is 44 px', () => {
        const role = (named: BoardTargetOffer['role']): BoardTargetOffer => ({
            role: named,
            chip: Pilfer
        })
        const offer: BoardOffer = {
            targets: new Map([
                ['pawn:p1:1', role('lit')],
                ['pawn:p1:2', role('dimmed')]
            ]),
            dimsRest: true
        }
        const drawn = sizedOffer(offer, chipSizesAt(0.9, true))
        const heightOf = (target: BoardTarget) => {
            const chip = chipOf(drawn, target)
            return chip && chipLayout(chip).height * 0.9
        }
        expect(heightOf('pawn:p1:1')).toBeCloseTo(44)
        expect(heightOf('pawn:p1:2')).toBeCloseTo(30)
    })
})

describe('Contract, Pick conventions: how far a chip’s press reaches', () => {
    const { pressed } = chipSizesAt(1, false)
    const box = chipBox(sized(Pilfer, pressed), Here)

    it('44 px tall where nothing else can be pressed near it', () => {
        expect(pressReach(box, pressed.press, [])).toEqual({ up: 22, down: 22 })
    })

    it('itself among the presses holds nothing back', () => {
        expect(pressReach(box, pressed.press, [box])).toEqual({ up: 22, down: 22 })
    })

    it('in a column the presses meet halfway, and none overlaps the next', () => {
        const under = { ...box, y: box.y + box.height + 7 }
        const first = pressReach(box, pressed.press, [box, under])
        const second = pressReach(under, pressed.press, [box, under])
        expect(first).toEqual({ up: 22, down: 18.5 })
        expect(second).toEqual({ up: 18.5, down: 22 })
    })

    it('a press beside it, clear of its width, holds nothing back', () => {
        const beside = { ...box, x: box.x + box.width + 4, y: box.y + box.height + 2 }
        expect(pressReach(box, pressed.press, [beside])).toEqual({ up: 22, down: 22 })
    })
})

describe('Contract, Pick conventions: words on a phone with many chips', () => {
    const step: BoardChip = {
        kind: 'role',
        label: 'Godspeed',
        tone: 'amber',
        art: [{ kind: 'step' }, { kind: 'word', word: 'Godspeed' }]
    }
    const offerOf = (targets: readonly BoardTarget[]): BoardOffer => ({
        targets: new Map(
            targets.map((target): [BoardTarget, BoardTargetOffer] => [
                target,
                { role: 'lit', chip: step }
            ])
        ),
        dimsRest: true
    })
    const spaces: readonly BoardTarget[] = [
        'space:space.forest.1',
        'space:space.forest.2',
        'space:space.forest.3',
        'space:space.desert.1'
    ]
    const wordsIn = (offer: BoardOffer) =>
        spaces.filter((space) => chipOf(offer, space)?.art?.some(({ kind }) => kind === 'word'))

    it('more than three places drop the word and keep their name; three, or a desk, keep it', () => {
        const crowded = sizedOffer(offerOf(spaces), chipSizesAt(0.37, true))
        expect(wordsIn(crowded)).toEqual([])
        expect(chipOf(crowded, spaces[0])?.label).toBe('Godspeed')
        const three = spaces.slice(0, 3)
        expect(wordsIn(sizedOffer(offerOf(three), chipSizesAt(0.37, true)))).toEqual(three)
        expect(wordsIn(sizedOffer(offerOf(spaces), chipSizesAt(0.62, false)))).toEqual(spaces)
    })
})
