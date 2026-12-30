import * as Type from 'typebox'
import { cannesTiles } from '../components/setup.js'
import {
    ALL_SIDES,
    Hex,
    hexKey,
    Link,
    linkEnds,
    linkFrom,
    neighborAt,
    oppositeSide,
    Side,
    turnSide
} from '../components/hexes.js'
import {
    hasPhone,
    isParty,
    tileDefinition,
    TileId,
    type TileDefinition
} from '../components/tiles.js'

export type PlacedTile = Type.Static<typeof PlacedTile>
export const PlacedTile = Type.Object({
    tileId: TileId,
    hex: Hex,
    // Steps of sixty degrees clockwise from the printed position.
    turns: Side
})

export interface Lot {
    hex: Hex
    turns: Side
    tile: TileDefinition
}

// A place that counts as one for every network: a hex, all of Cannes, or a whole party.
export type Site = string
export const CANNES: Site = 'cannes'

export class Town {
    readonly cannes: readonly (readonly Hex[])[]
    readonly lots: readonly Lot[]
    private readonly lotsByHex: ReadonlyMap<string, Lot>
    private readonly cannesHexes: ReadonlySet<string>
    private readonly partySites: ReadonlyMap<string, Site>

    constructor(playerCount: number, placed: readonly PlacedTile[]) {
        this.cannes = cannesTiles(playerCount)
        this.cannesHexes = new Set(this.cannes.flat().map(hexKey))
        this.lots = placed.map(({ tileId, hex, turns }) => ({
            hex,
            turns,
            tile: tileDefinition(tileId)
        }))
        this.lotsByHex = new Map(this.lots.map((lot) => [hexKey(lot.hex), lot]))
        this.partySites = this.findParties()
    }

    isCannes(hex: Hex): boolean {
        return this.cannesHexes.has(hexKey(hex))
    }

    lotAt(hex: Hex): Lot | undefined {
        return this.lotsByHex.get(hexKey(hex))
    }

    isBuilt(hex: Hex): boolean {
        return this.isCannes(hex) || this.lotAt(hex) !== undefined
    }

    hexes(): Hex[] {
        return [...this.cannes.flat(), ...this.lots.map(({ hex }) => hex)]
    }

    siteOf(hex: Hex): Site {
        if (this.isCannes(hex)) return CANNES
        const key = hexKey(hex)
        return this.partySites.get(key) ?? key
    }

    isPhone(hex: Hex): boolean {
        const lot = this.lotAt(hex)
        return lot !== undefined && hasPhone(lot.tile)
    }

    // The parties, each as the lots it spreads over, in the order their first tiles were laid.
    parties(): Lot[][] {
        const parties = new Map<Site, Lot[]>()
        for (const lot of this.lots) {
            if (!isParty(lot.tile)) continue
            const site = this.siteOf(lot.hex)
            const party = parties.get(site)
            if (party) party.push(lot)
            else parties.set(site, [lot])
        }
        return [...parties.values()]
    }

    openHexes(): Hex[] {
        const open = new Map<string, Hex>()
        for (const hex of this.hexes()) {
            for (const side of ALL_SIDES) {
                const neighbor = neighborAt(hex, side)
                if (!this.isBuilt(neighbor)) open.set(hexKey(neighbor), neighbor)
            }
        }
        return [...open.values()]
    }

    canLay(tileId: TileId, hex: Hex, turns: Side): boolean {
        if (this.isBuilt(hex)) return false
        if (!ALL_SIDES.some((side) => this.isBuilt(neighborAt(hex, side)))) return false
        const tile = tileDefinition(tileId)
        if (!isParty(tile)) return true
        const lot = { hex, turns, tile }
        return ALL_SIDES.every((side) => {
            const neighbor = this.lotAt(neighborAt(hex, side))
            if (!neighbor || !isParty(neighbor.tile)) return true
            return !this.invites(lot, side) && !this.invites(neighbor, oppositeSide(side))
        })
    }

    turnsAllowed(tileId: TileId, hex: Hex): Side[] {
        return ALL_SIDES.filter((turns) => this.canLay(tileId, hex, turns))
    }

    canLayAnywhere(tileId: TileId): boolean {
        return this.openHexes().some((hex) => this.turnsAllowed(tileId, hex).length > 0)
    }

    carriesRod(link: Link): boolean {
        const [from, to] = linkEnds(link)
        if (!this.isBuilt(from) || !this.isBuilt(to)) return false
        if (this.isCannes(from) && this.isCannes(to)) return false
        const here = this.lotAt(from)
        const there = this.lotAt(to)
        const herePartying = here !== undefined && isParty(here.tile)
        const therePartying = there !== undefined && isParty(there.tile)
        if (herePartying && therePartying) return false
        if (herePartying) return this.invites(here, link.side)
        if (therePartying) return this.invites(there, oppositeSide(link.side))
        return true
    }

    carriesCigar(link: Link): boolean {
        return this.carriesRod(link) && !linkEnds(link).some((hex) => this.isPhone(hex))
    }

    links(): Link[] {
        return this.hexes().flatMap((hex) =>
            ALL_SIDES.slice(0, 3)
                .map((side) => linkFrom(hex, side))
                .filter((link) => this.carriesRod(link))
        )
    }

    private invites(lot: Lot, side: Side): boolean {
        return (lot.tile.invitations ?? []).some((printed) => turnSide(printed, lot.turns) === side)
    }

    private findParties(): Map<string, Site> {
        const sites = new Map<string, Site>()
        for (const lot of this.lots) {
            const first = hexKey(lot.hex)
            if (!isParty(lot.tile) || sites.has(first)) continue
            const site = `party:${first}`
            const queue = [lot.hex]
            sites.set(first, site)
            for (let hex = queue.pop(); hex !== undefined; hex = queue.pop()) {
                for (const side of ALL_SIDES) {
                    const neighbor = this.lotAt(neighborAt(hex, side))
                    if (!neighbor || !isParty(neighbor.tile)) continue
                    const key = hexKey(neighbor.hex)
                    if (sites.has(key)) continue
                    sites.set(key, site)
                    queue.push(neighbor.hex)
                }
            }
        }
        return sites
    }
}
