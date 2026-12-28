<script lang="ts">
    import type { TileId } from '@tabletop/roads-and-boats'
    import type { Shore } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'
    import Fellows from './Fellows.svelte'
    import Others from './Others.svelte'

    // The banks on one side of a river, from north to south.
    let {
        tile,
        shores,
        choosable = false,
        wraps = false,
        goods,
        width = 34,
        slot = 11
    }: {
        tile: TileId
        shores: readonly Shore[]
        choosable?: boolean
        wraps?: boolean
        goods?: number
        width?: number
        slot?: number
    } = $props()

    const isParted = $derived(shores.length > 1)
    const drawn = $derived({ width, slot, crates: wraps })
</script>

<div class="side-banks" class:parted={isParted} class:wraps>
    {#each shores as shore (shore.place)}
        <Bank
            {shore}
            {choosable}
            {wraps}
            size={goods}
            rows={isParted || shore.piles.length < 3 ? 1 : 2}
        >
            {#snippet pieces({ place })}
                <div class="pieces">
                    <Others {tile} places={[place]} {...drawn} /><Fellows places={[place]} />
                </div>
            {/snippet}
        </Bank>
    {/each}
</div>

<style>
    .side-banks {
        position: relative;
        display: grid;
        align-items: center;
        min-width: 0;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .side-banks.wraps {
        flex: 1 1 0;
        align-items: start;
        overflow: visible;
    }

    .side-banks :global(.here) {
        padding-inline: 5px;
        white-space: normal;
    }

    .pieces {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .pieces:not(:has(*)) {
        display: none;
    }

    /* An arm of the river runs between the two. */
    .parted {
        grid-auto-rows: 1fr;
        gap: 22px;
    }

    .parted :global(.bank) {
        gap: 6px;
        padding-block: 5px;
    }
</style>
