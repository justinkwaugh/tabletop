import { centredTextShift } from '../presentation/textBaseline.js'
import { svgText } from '../presentation/svgDataUrl.js'

/** Stands out from the black city circles of ordinary stations, on every colour of hex. */
export const SpecialStationOutline = '#f59a00'

/** A white token bearing a company's initials, for a place the map prints for that company. */
export function companyInitialsMark(label: string): string {
    const size = label.length > 3 ? 11 : 13
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#111" stroke-width="3"/><text x="20" y="20" dy="${centredTextShift(size)}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-weight="800" font-size="${size}" fill="#111">${svgText(label)}</text></svg>`
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
