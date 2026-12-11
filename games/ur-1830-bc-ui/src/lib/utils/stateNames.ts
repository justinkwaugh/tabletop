import { HEX_IDS, KINGDOMS, hex, type KingdomId } from '@tabletop/ur-1830-bc'
import { hexCentre } from './hexGeometry.js'

export type StateLetter = { letter: string; x: number; y: number; angle: number }

// A state's name spelled out across its land, letter by letter, along the line its areas run,
// each letter turned to that line and reading left to right (or upward).
export function stateLetters(kingdomId: KingdomId, spread = 0.8): StateLetter[] {
    const centres = HEX_IDS.filter((hexId) => hex(hexId).kingdom === kingdomId).map(hexCentre)
    const mx = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
    const my = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
    let sxx = 0
    let sxy = 0
    let syy = 0
    for (const point of centres) {
        sxx += (point.x - mx) ** 2
        sxy += (point.x - mx) * (point.y - my)
        syy += (point.y - my) ** 2
    }
    const axis = 0.5 * Math.atan2(2 * sxy, sxx - syy)
    let ux = Math.cos(axis)
    let uy = Math.sin(axis)
    if (ux < -0.2 || (Math.abs(ux) <= 0.2 && uy > 0)) {
        ux = -ux
        uy = -uy
    }
    const angle = (Math.atan2(uy, ux) * 180) / Math.PI
    const along = centres.map((point) => (point.x - mx) * ux + (point.y - my) * uy)
    const from = Math.min(...along) * spread
    const to = Math.max(...along) * spread
    const name = KINGDOMS[kingdomId].name.toUpperCase()
    return [...name].map((letter, index) => {
        const t = name.length === 1 ? 0.5 : index / (name.length - 1)
        const distance = from + (to - from) * t
        return { letter, x: mx + ux * distance, y: my + uy * distance, angle }
    })
}

// A state's name set along a drawn line instead, the letters evenly spaced along it and each
// turned to the line where it stands.
export function lettersAlong(
    kingdomId: KingdomId,
    path: { x: number; y: number }[]
): StateLetter[] {
    const lengths = path
        .slice(1)
        .map((point, index) => Math.hypot(point.x - path[index].x, point.y - path[index].y))
    const total = lengths.reduce((sum, length) => sum + length, 0)
    const name = KINGDOMS[kingdomId].name.toUpperCase()
    return [...name].map((letter, index) => {
        let distance = name.length === 1 ? total / 2 : (index / (name.length - 1)) * total
        let segment = 0
        while (segment < lengths.length - 1 && distance > lengths[segment]) {
            distance -= lengths[segment]
            segment++
        }
        const from = path[segment]
        const to = path[segment + 1]
        const t = distance / lengths[segment]
        let angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
        if (angle > 90) angle -= 180
        if (angle <= -90) angle += 180
        return { letter, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, angle }
    })
}
