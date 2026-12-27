<script lang="ts">
    import type { Shore } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'

    // The banks on one side of a river, from north to south.
    let { shores, choosable }: { shores: readonly Shore[]; choosable: boolean } = $props()

    const isParted = $derived(shores.length > 1)
</script>

<div class="side-banks" class:parted={isParted}>
    {#each shores as shore (shore.places[0])}
        <Bank {shore} {choosable} rows={isParted || shore.piles.length < 3 ? 1 : 2} />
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

    .side-banks :global(.here) {
        white-space: normal;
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
