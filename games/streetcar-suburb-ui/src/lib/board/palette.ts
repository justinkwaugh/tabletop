import { Color } from '@tabletop/common'
import { HouseColor, type BoardStyle } from '@tabletop/streetcar-suburb'

// The two streetcar companies' colours, as the designer's examples draw them.
// `lane` is the paint of a lane down a street, a little darker than its line elsewhere.
export const LINE_COLORS: Record<
    string,
    { line: string; dark: string; light: string; lane: string }
> = {
    [Color.Red]: { line: '#d42f2a', dark: '#7a1512', light: '#f08b84', lane: '#c4372e' },
    [Color.Purple]: { line: '#7d3fa0', dark: '#3e1854', light: '#c79be0', lane: '#7c409e' }
}

// What runs along a company's lines in the town: red's are streetcar tracks, purple's bike paths.
export type Transit = 'streetcar' | 'bike'

export function transitOf(color: Color): Transit {
    return color === Color.Purple ? 'bike' : 'streetcar'
}

export function lineColors(color: Color) {
    return LINE_COLORS[color] ?? LINE_COLORS[Color.Red]
}

// The abstract set's discs and cubes, and an ink that reads on each.
export const PIECE_COLORS: Record<HouseColor, { fill: string; edge: string; ink: string }> = {
    [HouseColor.Blue]: { fill: '#2f6fbd', edge: '#173c6b', ink: '#e9f1fb' },
    [HouseColor.Yellow]: { fill: '#f2c230', edge: '#8a6a0c', ink: '#3b2e05' },
    [HouseColor.Black]: { fill: '#26272b', edge: '#060607', ink: '#e6e3dc' },
    [HouseColor.White]: { fill: '#f5f2ea', edge: '#8f8a7f', ink: '#3a3833' }
}

// The ground of a town lot whose house may be taken, as a zoning map colours it. A white house's is
// sand: a pale grey runs into the streets, and a darker one into the blue and black lots.
export const ZONE_TINTS: Record<HouseColor, string> = {
    [HouseColor.Blue]: '#93bce6',
    [HouseColor.Yellow]: '#efdc84',
    [HouseColor.Black]: '#94979b',
    [HouseColor.White]: '#d6c8ae'
}

// How solid a building stays where a line lost behind it shows through: the dark ones less, for a
// line to stand out as well on them.
export const SOLID: Record<BoardStyle, Record<HouseColor, number>> = {
    town: {
        [HouseColor.Blue]: 0.7,
        [HouseColor.Yellow]: 0.8,
        [HouseColor.Black]: 0.6,
        [HouseColor.White]: 0.8
    },
    abstract: {
        [HouseColor.Blue]: 0.6,
        [HouseColor.Yellow]: 0.8,
        [HouseColor.Black]: 0.6,
        [HouseColor.White]: 0.8
    }
}

export const COLOR_NAMES: Record<HouseColor, string> = {
    [HouseColor.Blue]: 'blue',
    [HouseColor.Yellow]: 'yellow',
    [HouseColor.Black]: 'black',
    [HouseColor.White]: 'white'
}

// A colour darkened towards black by `shade`, 1 leaving it as it is.
export function shadeOf(hex: string, shade: number): string {
    const value = Number.parseInt(hex.slice(1), 16)
    const channel = (shift: number) =>
        Math.round(((value >> shift) & 255) * shade)
            .toString(16)
            .padStart(2, '0')
    return `#${channel(16)}${channel(8)}${channel(0)}`
}
