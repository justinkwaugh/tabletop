// WebKit mis-scales `dominant-baseline: central` under CSS zoom (docs/phone-rendering.md), so
// centred text sits on its alphabetic baseline, lowered by the shift central would apply: a
// fraction of the font size, measured for each of the title's fonts.
export const CentralShift = {
    inter: 0.365,
    garamond: 0.355,
    cinzel: 0.305
} as const

// The baseline that centres a line of text on `y`.
export function centredBaseline(y: number, fontSize: number, shift: number): number {
    return y + fontSize * shift
}
