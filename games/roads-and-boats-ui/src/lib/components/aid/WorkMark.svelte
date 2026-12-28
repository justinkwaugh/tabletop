<script lang="ts" module>
    export type Work = 'road' | 'bridge' | 'wall' | 'broken' | 'power'
</script>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // What lies on the map between tiles, drawn as it is there.
    let { work }: { work: Work } = $props()

    const session = getGameSession()
    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<svg width="42" height="42" viewBox="-21 -21 42 42" aria-hidden="true">
    {#if work === 'road'}
        <path class="ink" d="M-17 0H17" stroke-width="13"></path>
        <path stroke="#f1e6cd" d="M-17 0H17" stroke-width="8.5"></path>
        <path stroke="#a8906a" d="M-15 0H15" stroke-width="1.6" stroke-dasharray="5 4"></path>
    {:else if work === 'bridge'}
        <path stroke="#3f57b5" d="M0 -20V20" stroke-width="15"></path>
        <rect class="edge" x="-16" y="-9" width="32" height="18" fill="#a9713c"></rect>
        <path stroke="#4f2d12" d="M-10 -6V6M-5 -6V6M0 -6V6M5 -6V6M10 -6V6" stroke-width="1.4"
        ></path>
        <path class="ink" d="M-18 -8H18M-18 8H18" stroke-width="4"></path>
        <path stroke="#5d3617" d="M-17 -8H17M-17 8H17" stroke-width="1.8"></path>
    {:else if work === 'power'}
        <path class="ink" d="M-18 0H18" stroke-width="6"></path>
        <path stroke="#ffd23f" d="M-16 0H16" stroke-width="2.8" stroke-dasharray="8 3"></path>
    {:else}
        <g style:fill>
            {#if work === 'wall'}
                <rect class="edge" x="-20" y="-7" width="40" height="14"></rect>
                <path
                    class="ink"
                    d="M-20 0H20M-12 -7V0M0 -7V0M12 -7V0M-6 0V7M6 0V7"
                    stroke-width="1.5"
                ></path>
            {:else}
                <path class="edge" d="M-20 -7H-6L-9 -3L-4 1L-8 7H-20Z"></path>
                <path class="edge" d="M20 -7H8L4 -2L8 2L5 7H20Z"></path>
                <path
                    class="ink"
                    d="M-20 0H-5M-13 -7V0M-16 0V7M5 0H20M13 -7V0M16 0V7"
                    stroke-width="1.5"
                ></path>
            {/if}
        </g>
    {/if}
</svg>

<style>
    svg {
        display: block;
    }

    path:not(.edge) {
        fill: none;
    }

    .ink {
        stroke: var(--rb-ink);
    }

    .edge {
        stroke: var(--rb-ink);
        stroke-width: 2;
    }
</style>
