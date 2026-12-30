<script lang="ts">
    import { ITEMS, type SomeStock } from '@tabletop/cannes'
    import ItemArt from './ItemArt.svelte'

    let { stock, size = 26 }: { stock: SomeStock; size?: number } = $props()
</script>

<span class="row"
    >{#each ITEMS as item (item)}
        {@const count = stock[item] ?? 0}
        {#if count > 0}<ItemArt {item} {count} {size} />{/if}
    {/each}</span
>

<style>
    .row {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 9px;
        padding: 0 4px 0 2px;
        vertical-align: middle;
    }
</style>
