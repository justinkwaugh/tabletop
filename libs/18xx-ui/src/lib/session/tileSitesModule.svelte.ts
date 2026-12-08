import { TrackConstruction } from '@tabletop/18xx'
import { withTileGroups } from '../maps/tileGroups.js'
import type { TilePlanSession } from './tilePlanModule.svelte.js'
import type { MapViewDefinition } from '../maps/stationPresentation.js'

type SitesMapView = Pick<MapViewDefinition, 'tileGroups'> & {
    map: Pick<MapViewDefinition['map'], 'definition'>
}

/**
 * The hexes a tile the player points at in the Tiles tab may be laid on next, as the upgrade
 * preview would offer it there: by the board and the tiles alone, whatever the phase, the
 * company's reach or the supply. Nothing it shows is an Action.
 */
export class TileSitesModule {
    constructor(
        private readonly session: TilePlanSession,
        private readonly mapView: () => SitesMapView,
        private readonly enabled: () => boolean
    ) {}

    private pointed = $state<string>()
    /** The tile pointed at, while the live board shows and no other look ahead holds the map. */
    definitionId = $derived.by(() =>
        this.enabled() && !this.session.viewingHistory && !this.session.publishing
            ? this.pointed
            : undefined
    )
    /** Every hex of the pieces the pointed tile fits, once a tile is pointed at. */
    locationIds = $derived.by((): readonly string[] => {
        const definitionId = this.definitionId
        return definitionId ? this.sitesOf(definitionId) : []
    })
    /** Each board's sites by tile, so pointing at a tile again finds them at once. */
    private readonly sitesByBoard = new WeakMap<object, Map<string, readonly string[]>>()

    point(definitionId: string | undefined) {
        this.pointed = definitionId
    }

    private sitesOf(definitionId: string): readonly string[] {
        const { state, rules } = this.session
        let sitesByTile = this.sitesByBoard.get(state)
        if (!sitesByTile) this.sitesByBoard.set(state, (sitesByTile = new Map()))
        let sites = sitesByTile.get(definitionId)
        if (!sites) {
            const construction = new TrackConstruction(state, rules.trackRules)
            const view = this.mapView()
            sites = withTileGroups(
                view,
                view.map.definition.locations
                    .filter((location) => construction.hasFutureLayOf(location.id, definitionId))
                    .map((location) => location.id)
            )
            sitesByTile.set(definitionId, sites)
        }
        return sites
    }
}
