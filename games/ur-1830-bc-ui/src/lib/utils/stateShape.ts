import { HEX_IDS, hex, type KingdomId } from '@tabletop/ur-1830-bc'
import { HEX_RADIUS, hexCentre, hexPoints } from './hexGeometry.js'

// A state's areas drawn small: its shape on the map, as a view box round its hexes, the hexes,
// and their outline as one path.
export function stateShape(kingdomId: KingdomId) {
    const hexIds = HEX_IDS.filter((hexId) => hex(hexId).kingdom === kingdomId)
    const centres = hexIds.map(hexCentre)
    const xs = centres.map((point) => point.x)
    const ys = centres.map((point) => point.y)
    const box = {
        x: Math.min(...xs) - HEX_RADIUS,
        y: Math.min(...ys) - HEX_RADIUS,
        width: Math.max(...xs) - Math.min(...xs) + 2 * HEX_RADIUS,
        height: Math.max(...ys) - Math.min(...ys) + 2 * HEX_RADIUS
    }
    // All the areas as one path, so a fill shows no seams between them.
    const outline = hexIds.map((hexId) => `M${hexPoints(hexId).replaceAll(' ', ' L')} Z`).join(' ')
    return { viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, hexIds, outline }
}
