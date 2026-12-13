import { assertExists } from '@tabletop/common'
import {
    canTurn,
    cellPoint,
    craftsmanCells,
    type CellId,
    type CraftsmanSite,
    type CraftsmanType
} from '@tabletop/great-zimbabwe'

function quartersClockwiseFromEast(
    type: CraftsmanType,
    site: CraftsmanSite,
    about: CellId
): number {
    const other = craftsmanCells(type, site.cell, site.turned).find((cell) => cell !== about)
    assertExists(other, `A ${type} tile that turns covers a second square`)
    const from = cellPoint(about)
    const to = cellPoint(other)
    if (to.x > from.x) return 0
    if (to.y > from.y) return 1
    if (to.x < from.x) return 2
    return 3
}

// In the order presses on the square step through them: clockwise from the way the tile lies
// unturned, or for a square tile the placement with its corner there first.
export function sitesAbout(
    type: CraftsmanType,
    sites: readonly CraftsmanSite[],
    about: CellId
): CraftsmanSite[] {
    const covering = sites.filter((site) =>
        craftsmanCells(type, site.cell, site.turned).includes(about)
    )
    if (!canTurn(type)) {
        return covering.toSorted((a, b) => Number(b.cell === about) - Number(a.cell === about))
    }
    const unturned = quartersClockwiseFromEast(type, { cell: about, turned: false }, about)
    const turn = (site: CraftsmanSite) =>
        (quartersClockwiseFromEast(type, site, about) - unturned + 4) % 4
    return covering.toSorted((a, b) => turn(a) - turn(b))
}

export function pressedSite(
    type: CraftsmanType,
    sites: readonly CraftsmanSite[],
    pressed: CellId,
    held?: CraftsmanSite
): CraftsmanSite | undefined {
    const about = sitesAbout(type, sites, pressed)
    if (about.length === 0) return undefined
    const index = held
        ? about.findIndex((site) => site.cell === held.cell && site.turned === held.turned)
        : -1
    if (!canTurn(type)) return index >= 0 ? about[index] : about[0]
    return about[(index + 1) % about.length]
}

export function canTurnInPlace(
    type: CraftsmanType,
    sites: readonly CraftsmanSite[],
    held: CraftsmanSite
): boolean {
    if (!canTurn(type)) return false
    return craftsmanCells(type, held.cell, held.turned).some(
        (cell) => sitesAbout(type, sites, cell).length > 1
    )
}
