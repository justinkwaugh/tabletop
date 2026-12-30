import type { BoardRole } from './boardOffer.js'

export const LitInk = 'var(--feudum-accent)'
export const RefusedInk = 'var(--feudum-danger)'

/**
 * In the board's units. Plain strokes, one on the other, since a blur costs a phone a bitmap
 * wherever the view moves (docs/phone-rendering.md).
 */
const GlowStrokes = [
    { wider: 34, opacity: 0.1 },
    { wider: 24, opacity: 0.14 },
    { wider: 15, opacity: 0.22 },
    { wider: 8, opacity: 0.35 }
] as const
const RoadGlowStrokes = [
    { wider: 26, opacity: 0.12 },
    { wider: 17, opacity: 0.2 },
    { wider: 9, opacity: 0.3 }
] as const

export interface PickGlow {
    readonly ink: string
    readonly strength: number
    readonly spread: number
}

export interface GlowStroke {
    readonly width: number
    readonly opacity: number
}

const LitGlow = { strength: 1, spread: 1 } as const
const PickedGlow = { strength: 1.4, spread: 1.2 } as const
/** R-3.7.1 */
const FarStrength = 0.5

export interface PickLook {
    readonly ring: number
    readonly ink: string
    readonly dash?: string
    readonly glow?: PickGlow
    readonly core?: number
    readonly raised: boolean
    readonly refused: boolean
}

/** In the board's units. */
export const PickedRise = 24

export const SecondRingGap = 9

/** R-3.7.1 */
export const StepCountLook = { radius: 15, edge: 2.5, inset: 10 } as const

const LitRing = 6
const PickedRing = 11
const DecidedRing = 5
const RefusedRing = 8
const CoreShare = 0.45
/** R-3.13.2 */
const StarveDash = '12 7'
const FarRing = 4
const LeavingRing = 3
const FarDash = '10 7'
/** R-3.7.1 */
export const FarInk = 'color-mix(in srgb, var(--feudum-accent) 60%, transparent)'

/** R-3.7.1 */
export function farLook(look: PickLook): PickLook {
    const { glow } = look
    return {
        ...look,
        ring: FarRing,
        ink: FarInk,
        dash: FarDash,
        ...(glow ? { glow: { ...glow, strength: glow.strength * FarStrength } } : {})
    }
}

const SmallRing = 4
/** R-3.7.4 Half as wide, so the next good on the plate keeps its own. */
const SmallSpread = 0.5

/** R-3.7.4 */
export function smallLook(look: PickLook): PickLook {
    const { glow } = look
    return {
        ...look,
        ring: SmallRing,
        ...(glow ? { glow: { ...glow, spread: glow.spread * SmallSpread } } : {})
    }
}

export function wayLook(look: PickLook, ink: string): PickLook {
    return { ...look, ink }
}

export function ringGlow({ ring, glow }: PickLook): GlowStroke[] {
    return glow
        ? GlowStrokes.map(({ wider, opacity }) => ({
              width: ring + wider * glow.spread,
              opacity: opacity * glow.strength
          }))
        : []
}

/** In px. */
const PieceRing = 3

export const LitPieceGlow = GlowStrokes.toReversed()
    .map(({ wider, opacity }) => {
        const spread = (wider / 2) * (PieceRing / LitRing)
        const ink = `color-mix(in srgb, ${LitInk} ${Math.round(opacity * 100)}%, transparent)`
        return `0 0 0 ${spread}px ${ink}`
    })
    .join(', ')

const RoadGlows = {
    lit: LitGlow,
    far: { ...LitGlow, strength: FarStrength },
    picked: PickedGlow
} as const

export function roadGlow(width: number, kind: keyof typeof RoadGlows): GlowStroke[] {
    const { strength, spread } = RoadGlows[kind]
    return RoadGlowStrokes.map(({ wider, opacity }) => ({
        width: width + wider * spread,
        opacity: opacity * strength
    }))
}

export function coreOf(width: number): number {
    return width * CoreShare
}

/** R-3.13.2 */
export function dashedLook(look: PickLook): PickLook {
    return { ...look, dash: StarveDash }
}

/** The role says what is legal; this never decides it. */
export function pickLook(
    role: BoardRole,
    { ink = LitInk, refused = false }: { readonly ink?: string; readonly refused?: boolean } = {}
): PickLook | undefined {
    if (refused && role === 'dimmed') {
        return {
            ring: RefusedRing,
            ink: RefusedInk,
            glow: { ink: RefusedInk, ...LitGlow },
            raised: false,
            refused: true
        }
    }
    switch (role) {
        case 'lit': {
            return {
                ring: LitRing,
                ink,
                glow: { ink, ...LitGlow },
                raised: false,
                refused: false
            }
        }
        case 'picked': {
            return {
                ring: PickedRing,
                ink,
                glow: { ink, ...PickedGlow },
                core: coreOf(PickedRing),
                raised: true,
                refused: false
            }
        }
        case 'leaving': {
            return { ring: LeavingRing, ink, raised: false, refused: false }
        }
        case 'being-decided': {
            return { ring: DecidedRing, ink, raised: false, refused: false }
        }
        case 'open':
        case 'dimmed':
        case 'plain': {
            return undefined
        }
    }
}
