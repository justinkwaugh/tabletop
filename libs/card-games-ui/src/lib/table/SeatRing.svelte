<script lang="ts">
    import type { Snippet } from 'svelte'
    import { tableLayout, type SeatSpot } from './tableLayout.js'

    // The other players' seats, round a table positioned by the title. Its height and width are the
    // title's, and so are the distances in the style below.
    let {
        seats,
        narrow = false,
        spots,
        seat
    }: {
        // From the viewer's seat round the table in turn order.
        seats: readonly string[]
        // A phone's table.
        narrow?: boolean
        spots?: readonly SeatSpot[]
        seat: Snippet<[playerId: string, side: SeatSpot['side']]>
    } = $props()

    const others = $derived(spots ?? tableLayout(seats.length, narrow).others)
</script>

{#each seats.slice(1) as playerId, index (playerId)}
    {@const spot = others[index]}
    {#if spot}
        <div class="spot {spot.side}" style:--along={spot.along}>
            {@render seat(playerId, spot.side)}
        </div>
    {/if}
{/each}

<style>
    .spot {
        position: absolute;
    }

    .top {
        top: var(--seat-top, 18px);
        left: calc(var(--along) * 100%);
        transform: translateX(-50%);
    }

    .left,
    .right {
        top: calc(var(--seat-upper, 300px) + var(--along) * var(--seat-step, 230px));
    }

    .left {
        left: var(--seat-side, 40px);
    }

    .right {
        right: var(--seat-side, 40px);
    }
</style>
