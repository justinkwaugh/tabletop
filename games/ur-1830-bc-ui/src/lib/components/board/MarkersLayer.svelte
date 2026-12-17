<script lang="ts">
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MarkerAnimator } from '$lib/animators/markerAnimator.svelte.js'
    import { pieceCentre } from '$lib/utils/hexGeometry.js'
    import OwnershipMarker from './OwnershipMarker.svelte'

    // The players' ownership markers, in the middle of their land, or below a pump built on it.
    let {
        lowered = new Set()
    }: {
        // Areas with a name across their middle: their markers sit lower, clear of it.
        lowered?: ReadonlySet<string>
    } = $props()

    const PUMPED = 22
    const NAMED = 24

    const session = getGameSession()
    const offsetOf = (hexId: HexId, pumped: boolean) =>
        lowered.has(hexId) ? NAMED : pumped ? PUMPED : 0
    const animator = new MarkerAnimator(session, (hexId, pumped) => offsetOf(hexId, pumped))
</script>

<g {@attach animator.attach}>
    {#each animator.markers as marker (marker.key)}
        {@const centre = pieceCentre(marker.hexId)}
        <g transform="translate({centre.x} {centre.y + offsetOf(marker.hexId, marker.pumped)})">
            <g {@attach animator.marker(marker.key)}>
                <OwnershipMarker
                    x={0}
                    y={0}
                    color={session.colors.getPlayerColor(marker.playerId)}
                    flipped={marker.flipped}
                />
            </g>
        </g>
    {/each}
</g>
