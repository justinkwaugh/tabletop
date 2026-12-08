export type TokenTone = {
    face: string
    side: string
    seam: string
    outline: string
    studentRing: string
}

const DARK_LUMINANCE = 0.3
const LIGHT_LUMINANCE = 0.7
const INK = '#1b1712'
const PAPER = '#ffffff'
const CREAM = '#fff3d6'

function luminance(hex: string): number {
    const value = Number.parseInt(hex.slice(1), 16)
    const red = (value >> 16) & 255
    const green = (value >> 8) & 255
    const blue = value & 255
    return (red * 0.299 + green * 0.587 + blue * 0.114) / 255
}

// A dark token's edges are told apart by a lighter seam, a lighter token's by a darker one.
export function tokenTone(face: string): TokenTone {
    const brightness = luminance(face)
    const dark = brightness < DARK_LUMINANCE
    const light = brightness > LIGHT_LUMINANCE
    return {
        face,
        side: `color-mix(in srgb, ${face} ${dark ? 45 : 70}%, black)`,
        seam: dark
            ? `color-mix(in srgb, ${face} 72%, white)`
            : `color-mix(in srgb, ${face} 50%, black)`,
        outline: light ? INK : PAPER,
        studentRing: light ? INK : CREAM
    }
}
