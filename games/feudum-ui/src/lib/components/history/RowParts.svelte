<script lang="ts">
    import { unbroken, type Part } from '$lib/model/rowParts.js'
    import PartPicture from './PartPicture.svelte'

    let { row, size }: { row: readonly Part[]; size: number } = $props()
</script>

<span class="row" data-row style:min-height="{size * 1.05}px">
    {#each unbroken(row) as parts, group (group)}
        {#if parts.length === 1}
            <PartPicture part={parts[0]} {size} />
        {:else}
            <span class="unbroken">
                {#each parts as part, index (index)}<PartPicture {part} {size} />{/each}
            </span>
        {/if}
    {/each}
</span>

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 6px;
    }

    .unbroken {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
</style>
