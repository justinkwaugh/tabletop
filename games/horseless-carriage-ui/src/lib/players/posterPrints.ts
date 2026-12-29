import { Brand } from '@tabletop/horseless-carriage'

export const PRINT_SIZE = { width: 309, height: 86 }

// The middle of the company's piece, which rays and rings go out from.
const MIDDLE = { x: 264, y: 43 }

type Print = {
    d: string
    /** The width of the lines; without it the shapes are filled. */
    line?: number
}

function repeat(count: number, draw: (index: number) => string): string {
    return Array.from({ length: count }, (_unused, index) => draw(index)).join('')
}

function ray(index: number): string {
    const reach = 420
    const [from, to] = [index * 20, index * 20 + 10].map((degrees) => (degrees * Math.PI) / 180)
    const point = (angle: number) =>
        `L${(MIDDLE.x + reach * Math.cos(angle)).toFixed(1)} ${(MIDDLE.y + reach * Math.sin(angle)).toFixed(1)}`
    return `M${MIDDLE.x} ${MIDDLE.y}${point(from)}${point(to)}Z`
}

function ring(index: number): string {
    const [across, up] = [60 + index * 48, 40 + index * 32]
    return `M${MIDDLE.x - across} ${MIDDLE.y}a${across} ${up} 0 1 0 ${across * 2} 0a${across} ${up} 0 1 0 ${-across * 2} 0Z`
}

/** What is printed behind the name on each company's poster. */
export const POSTER_PRINTS: Record<Brand, Print> = {
    [Brand.Ford]: { d: repeat(6, ring), line: 15 },
    [Brand.Vauxhall]: { d: repeat(18, ray) },
    [Brand.Benz]: { d: repeat(10, (index) => `M${index * 44 - 100} 96l78 -106h22l-78 106Z`) },
    [Brand.Peugeot]: {
        d: repeat(10, (index) => `M${index * 40 - 60} -10l48 53l-48 53h20l48 -53l-48 -53Z`)
    },
    [Brand.Fiat]: {
        d: repeat(5, (row) => `M-20 ${row * 21}${repeat(4, () => 'q24 -20 48 0t48 0')}`),
        line: 9
    }
}
