<script lang="ts">
    import { UnitKind, type Empire } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { EMPIRE_TONES } from '$lib/utils/palette.js'
    import CubeShape from './CubeShape.svelte'
    import CylinderShape from './CylinderShape.svelte'

    // A wooden piece in a line of text or a row: a player's cube or an empire's cylinder.
    let {
        unit,
        playerId,
        empire,
        size = 16
    }: { unit: UnitKind; playerId?: string; empire?: Empire; size?: number } = $props()

    const session = getGameSession()
</script>

<svg viewBox="-11.5 -11.5 23 23" width={size} height={size} aria-hidden="true">
    {#if empire}
        <CylinderShape tones={EMPIRE_TONES[empire]} lying={unit === UnitKind.Road} />
    {:else if playerId}
        <CubeShape tones={session.tonesOf(playerId)} />
    {/if}
</svg>

<style>
    svg {
        display: inline-block;
        flex-shrink: 0;
        vertical-align: -0.2em;
    }
</style>
