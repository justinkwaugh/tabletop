import { describe, expect, it } from 'vitest'
import {
    LitInk,
    LitPieceGlow,
    RefusedInk,
    coreOf,
    farLook,
    pickLook,
    ringGlow,
    roadGlow,
    wayLook,
    type PickLook
} from './pickLook.js'

function lookOf(look: PickLook | undefined): PickLook {
    if (!look) {
        throw new Error('The role has a look')
    }
    return look
}
const strokesOf = (look: PickLook) =>
    ringGlow(look).map(({ width, opacity }) => [
        Number((width - look.ring).toFixed(3)),
        Number(opacity.toFixed(3))
    ])

describe('pickLook (contract: Pick conventions)', () => {
    it('a lit pick is ringed in gold when no ink is given', () => {
        expect(LitInk).toBe('var(--feudum-accent)')
        expect(pickLook('lit')).toMatchObject({
            ink: LitInk,
            raised: false,
            refused: false
        })
        expect(pickLook('lit')?.ring).toBeGreaterThan(0)
        expect(pickLook('lit')?.core).toBeUndefined()
    })

    it('a lit ring glows in its ink: four strokes, the widest the faintest', () => {
        const look = lookOf(pickLook('lit'))
        expect(look.glow?.ink).toBe(LitInk)
        expect(strokesOf(look)).toEqual([
            [34, 0.1],
            [24, 0.14],
            [15, 0.22],
            [8, 0.35]
        ])
    })

    it('R-3.7.1 a space further off keeps its dashed ring, its glow as wide and half as strong', () => {
        const far = farLook(lookOf(pickLook('lit')))
        expect(far.dash).toBeDefined()
        expect(strokesOf(far)).toEqual([
            [34, 0.05],
            [24, 0.07],
            [15, 0.11],
            [8, 0.175]
        ])
    })

    it('R-3.7.1 a space ringed in its way’s ink still glows gold', () => {
        const look = wayLook(lookOf(pickLook('lit')), 'var(--feudum-route-ship)')
        expect(look).toMatchObject({ ink: 'var(--feudum-route-ship)', glow: { ink: LitInk } })
    })

    it('a lit road glows in three strokes, one further off half as strong, the trail as a pick does', () => {
        const strokes = (as: 'lit' | 'far' | 'picked') =>
            roadGlow(10, as).map(({ width, opacity }) => [
                Number((width - 10).toFixed(3)),
                Number(opacity.toFixed(3))
            ])
        expect(strokes('lit')).toEqual([
            [26, 0.12],
            [17, 0.2],
            [9, 0.3]
        ])
        expect(strokes('far')).toEqual([
            [26, 0.06],
            [17, 0.1],
            [9, 0.15]
        ])
        expect(strokes('picked')).toEqual([
            [31.2, 0.168],
            [20.4, 0.28],
            [10.8, 0.42]
        ])
    })

    it('a grown board’s lit piece glows to the scale of its ring, with no blur', () => {
        const rings = LitPieceGlow.split(', 0 0 0 ')
        expect(rings).toHaveLength(4)
        expect(LitPieceGlow).toMatch(
            /^0 0 0 2px .* 35%.* 3\.75px .* 22%.* 6px .* 14%.* 8\.5px .* 10%/
        )
    })

    it("the ring's colour is a parameter: lit and picked take the ink given", () => {
        const ink = 'var(--feudum-seat-blue)'
        expect(pickLook('lit', { ink })?.ink).toBe(ink)
        expect(pickLook('picked', { ink })?.ink).toBe(ink)
    })

    it('a picked pick is raised, on a wider ring with a white line in it, its glow stronger and wider', () => {
        const lit = pickLook('lit')
        const picked = pickLook('picked')
        expect(picked).toMatchObject({ refused: false, core: coreOf(picked?.ring ?? 0) })
        expect(coreOf(10)).toBe(4.5)
        expect(strokesOf(lookOf(picked))).toEqual([
            [40.8, 0.14],
            [28.8, 0.196],
            [18, 0.308],
            [9.6, 0.49]
        ])
        expect(picked?.raised).toBe(true)
        expect(picked?.ring).toBeGreaterThan(lit?.ring ?? 0)
    })

    it('a refused press rings and glows red, unraised, while the offer still dims its target', () => {
        expect(pickLook('dimmed', { refused: true })).toMatchObject({
            ink: RefusedInk,
            glow: { ink: RefusedInk, strength: 1, spread: 1 },
            raised: false,
            refused: true
        })
        expect(RefusedInk).toBe('var(--feudum-danger)')
    })

    it('a target that turns lit, picked or plain while marked refused takes that look, not the red one', () => {
        expect(pickLook('lit', { refused: true })).toEqual(pickLook('lit'))
        expect(pickLook('picked', { refused: true })).toEqual(pickLook('picked'))
        expect(pickLook('plain', { refused: true })).toBeUndefined()
    })

    it("being decided by another seat: a solid ring in the deciding seat's ink, never gold, with no glow", () => {
        const look = pickLook('being-decided', { ink: 'var(--feudum-seat-blue)' })
        expect(look).toMatchObject({ ink: 'var(--feudum-seat-blue)', raised: false })
        expect(look?.glow).toBeUndefined()
        expect(look?.dash).toBeUndefined()
    })

    it('dimmed and plain draw no ring', () => {
        expect(pickLook('dimmed')).toBeUndefined()
        expect(pickLook('plain')).toBeUndefined()
    })
})
