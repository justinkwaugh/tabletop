<script lang="ts">
    import type { Color } from '@tabletop/common'
    import type { HexId, UrGameState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MarkerAnimator, markersOf } from '$lib/animators/markerAnimator.svelte.js'
    import { pieceCentre } from '$lib/utils/hexGeometry.js'
    import OwnershipMarker from './OwnershipMarker.svelte'

    // The players' ownership markers, in the middle of their land, or below a pump built on it.
    // A still picture of a past position draws its markers where they stood, without moving them.
    let {
        lowered = new Set(),
        still
    }: {
        // Areas with a name across their middle: their markers sit lower, clear of it.
        lowered?: ReadonlySet<string>
        still?: { state: UrGameState; colorOf: (playerId: string) => Color | undefined }
    } = $props()

    const PUMPED = 22
    const NAMED = 24

    const session = getGameSession()
    const offsetOf = (hexId: HexId, pumped: boolean) =>
        lowered.has(hexId) ? NAMED : pumped ? PUMPED : 0
    // A map is still or live for its whole life, so the animator is made once, or never.
    // svelte-ignore state_referenced_locally
    const animator = still
        ? undefined
        : new MarkerAnimator(session, (hexId, pumped) => offsetOf(hexId, pumped))
    const markers = $derived(still ? markersOf(still.state) : (animator?.markers ?? []))
    const colorOf = (playerId: string) =>
        still ? still.colorOf(playerId) : session.colors.getPlayerColor(playerId)
</script>

<g {@attach animator?.attach}>
    {#each markers as marker (marker.key)}
        {@const centre = pieceCentre(marker.hexId)}
        <g transform="translate({centre.x} {centre.y + offsetOf(marker.hexId, marker.pumped)})">
            <g {@attach animator?.marker(marker.key)}>
                <OwnershipMarker
                    x={0}
                    y={0}
                    color={colorOf(marker.playerId)}
                    flipped={marker.flipped}
                />
            </g>
        </g>
    {/each}
</g>
