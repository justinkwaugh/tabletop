// CSS's cubic-bezier(0.2, 0.8, 0.2, 1) as a tween's ease: away at once, half the way in the first
// seventh of its time and settling over the rest, so what answers a tap is seen to answer it.
export function quickOut(progress: number): number {
    if (progress <= 0) return 0
    if (progress >= 1) return 1
    // The curve's own parameter at this time, by halving.
    let low = 0
    let high = 1
    for (let step = 0; step < 24; step++) {
        const middle = (low + high) / 2
        if (0.6 * (1 - middle) * middle + middle ** 3 < progress) low = middle
        else high = middle
    }
    const t = (low + high) / 2
    return 2.4 * (1 - t) ** 2 * t + 3 * (1 - t) * t ** 2 + t ** 3
}
