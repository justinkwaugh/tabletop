<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hexPoints } from '$lib/utils/boardGeometry.js'

    const gameSession = getGameSession()

    const tag = $derived(gameSession.cityNameTag)

    /** The gold edge round a city its name tag names, in board units. */
    const RING_WIDTH = 4
</script>

<!-- Contract, Look: city name tag. The named city's whole outline lit in gold while its tag shows,
     over the flights and under the hit targets; it takes no press. -->
{#if tag}
    <polygon
        points={hexPoints(tag.hexId)}
        fill="none"
        stroke="var(--rtr-gold)"
        stroke-width={RING_WIDTH}
        stroke-linejoin="round"
        pointer-events="none"
        aria-hidden="true"
        data-name-tag-ring={tag.cityId}
    ></polygon>
{/if}
