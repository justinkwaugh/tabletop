import { type Hex, type Link, linkEnds, sameLink } from '../components/hexes.js'
import { hasPhone } from '../components/tiles.js'
import { CANNES, type Lot, type Site, type Town } from './town.js'

const PHONE_LINE: Site = 'phone line'

export class Network {
    private readonly reached: ReadonlySet<Site>
    private readonly onPhoneLine: boolean

    constructor(
        private readonly town: Town,
        readonly rods: readonly Link[],
        private readonly cigars: readonly Link[]
    ) {
        this.reached = this.findReach()
        this.onPhoneLine = rods.some((rod) => this.endsOnPhone(rod))
    }

    reachesHex(hex: Hex): boolean {
        return this.reached.has(this.town.siteOf(hex))
    }

    reachesCannes(): boolean {
        return this.reached.has(CANNES)
    }

    // The tiles a player may use. A tile with a phone line needs a rod on the tile itself.
    lots(): Lot[] {
        return this.town.lots.filter((lot) =>
            hasPhone(lot.tile) ? this.hasRodOn(lot.hex) : this.reachesHex(lot.hex)
        )
    }

    // Whether another rod here would join the network. The first rod may go anywhere.
    joinsRod(link: Link): boolean {
        if (this.rods.length === 0) return true
        return this.touches(link) || (this.onPhoneLine && this.endsOnPhone(link))
    }

    touches(link: Link): boolean {
        return linkEnds(link).some((hex) => this.reachesHex(hex))
    }

    without(rod: Link): Network {
        return new Network(
            this.town,
            this.rods.filter((other) => !sameLink(other, rod)),
            this.cigars
        )
    }

    isWhole(): boolean {
        if (this.rods.length < 2) return true
        const places = this.rods.map((rod) => this.ends(rod))
        const joints = [...places, ...this.cigars.map((cigar) => this.ends(cigar))]
        const joined = this.spread(places[0], joints)
        return places.every((sites) => sites.some((site) => joined.has(site)))
    }

    private findReach(): Set<Site> {
        const sitesOf = (link: Link) => linkEnds(link).map((hex) => this.town.siteOf(hex))
        return this.spread(this.rods.flatMap(sitesOf), this.cigars.map(sitesOf))
    }

    private spread(from: readonly Site[], joints: readonly (readonly Site[])[]): Set<Site> {
        const reached = new Set(from)
        for (let grown = true; grown;) {
            const before = reached.size
            for (const joint of joints) {
                if (joint.some((site) => reached.has(site))) {
                    for (const site of joint) reached.add(site)
                }
            }
            grown = reached.size > before
        }
        return reached
    }

    private ends(link: Link): Site[] {
        return linkEnds(link).map((hex) =>
            this.town.isPhone(hex) ? PHONE_LINE : this.town.siteOf(hex)
        )
    }

    private endsOnPhone(link: Link): boolean {
        return linkEnds(link).some((hex) => this.town.isPhone(hex))
    }

    private hasRodOn(hex: Hex): boolean {
        return this.rods.some((rod) =>
            linkEnds(rod).some((end) => end.q === hex.q && end.r === hex.r)
        )
    }
}
