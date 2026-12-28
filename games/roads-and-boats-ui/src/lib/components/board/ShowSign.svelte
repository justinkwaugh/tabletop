<script lang="ts">
    import { worksNeeded, type Show } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A picture frame beside a home, with how many works the next exhibition there needs, and the
    // colors of the players who have shown there.
    let {
        shows,
        x,
        y,
        large = false
    }: { shows: readonly Show[]; x: number; y: number; large?: boolean } = $props()

    const session = getGameSession()
    const needed = $derived(worksNeeded(shows))
</script>

<g
    transform="translate({x.toFixed(1)} {y.toFixed(1)}){large
        ? ' translate(22 -14) scale(1.75)'
        : ''}"
>
    <rect class="side" x="-22" y="-23" width="52" height="54" rx="3"></rect>
    <rect class="wood" x="-26" y="-28" width="52" height="54" rx="3"></rect>
    <rect class="canvas" class:full={needed === undefined} x="-17" y="-19" width="34" height="36"
    ></rect>
    {#if needed !== undefined}<text y="14">{needed}</text>{/if}
    {#each shows as { playerId }, index (playerId)}
        <rect
            class="by"
            x={(index - shows.length / 2) * 21}
            y="20"
            width="21"
            height="19"
            style:fill={session.colorOf(playerId)}
        ></rect>
    {/each}
</g>

<style>
    rect {
        stroke: #1d1713;
        stroke-width: 4;
    }

    .side {
        fill: #7a5620;
    }

    .wood {
        fill: #d9a441;
    }

    .canvas {
        fill: #fbf5e7;
        stroke-width: 3;
    }

    .full {
        fill: #5b524a;
    }

    text {
        font: 900 40px/1 var(--rb-cut);
        text-anchor: middle;
        fill: #1d1713;
    }
</style>
