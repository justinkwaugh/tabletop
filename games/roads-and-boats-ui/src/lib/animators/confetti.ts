export type Bit = {
    // Pixels and degrees a second.
    readonly vx: number
    readonly vy: number
    readonly spin: number
    readonly width: number
    readonly height: number
    readonly color: number
}

const COUNT = 22

// A fan of paper, the same for every exhibition.
export const CONFETTI: readonly Bit[] = Array.from({ length: COUNT }, (_, index) => {
    const across = (index / (COUNT - 1)) * 2 - 1
    const uneven = ((index * 7) % 5) / 4
    return {
        vx: across * (150 + uneven * 70),
        vy: -(175 + uneven * 120) * (1 - 0.35 * across * across),
        spin: (index % 2 === 0 ? 1 : -1) * (240 + uneven * 320),
        width: 8 + (index % 3) * 2,
        height: 6 + ((index * 5) % 4),
        color: index % 4
    }
})
