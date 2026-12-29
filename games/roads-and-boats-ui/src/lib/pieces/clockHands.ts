export function clockHands(radius: number): string {
    const [top, hub, x, y] = [-0.52, 0.04, 0.36, 0.3].map((part) => (part * radius).toFixed(1))
    return `M0 ${top}V${hub}L${x} ${y}`
}
