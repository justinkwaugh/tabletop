<script lang="ts">
    import { isGenre, type Item } from '@tabletop/cannes'
    import { itemArt } from '$lib/images/art.js'
    import { counted } from '$lib/words/itemWords.js'

    let { item, size = 30, count = 1 }: { item: Item; size?: number; count?: number } = $props()

    const width = $derived(isGenre(item) ? Math.round(size * 0.68) : size)
</script>

<span class="item" style:width="{width}px" style:height="{size}px">
    <img src={itemArt(item)} {width} height={size} alt={counted(item, count)} draggable="false" />
    {#if count > 1}<b aria-hidden="true">{count}</b>{/if}
</span>

<style>
    .item {
        position: relative;
        display: inline-block;
        flex: none;
        vertical-align: middle;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
        max-width: none;
        border: 1.5px solid var(--cn-ink);
        border-radius: 2px;
    }

    b {
        position: absolute;
        right: -6px;
        bottom: -5px;
        min-width: 17px;
        padding: 0 4px;
        border-radius: 9px;
        font: 700 13px/17px var(--cn-body);
        text-align: center;
        box-shadow: 0 0 0 1.5px var(--cn-table);
        color: var(--cn-light);
        background: var(--cn-ink);
    }
</style>
