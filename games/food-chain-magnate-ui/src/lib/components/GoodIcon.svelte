<script lang="ts">
    import { GOOD_NAMES, type Good } from '@tabletop/food-chain-magnate'
    import { GOOD_ART, GOOD_STICKER_ART } from '$lib/utils/art.js'

    // A sticker has an ink and cream outline, so it stays clear on the dark counter.
    let {
        good,
        size = 20,
        count,
        sticker = false
    }: { good: Good; size?: number; count?: number; sticker?: boolean } = $props()
</script>

<span class="good" title={GOOD_NAMES[good]}>
    <img
        src={sticker ? GOOD_STICKER_ART[good] : GOOD_ART[good]}
        alt={GOOD_NAMES[good]}
        draggable="false"
        style:max-width="{size}px"
        style:max-height="{size}px"
    />
    {#if count !== undefined}<span class="count">{count}</span>{/if}
</span>

<style>
    .good {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
    }
    img {
        width: auto;
        height: auto;
        flex-shrink: 0;
    }
    .count {
        font-family: var(--fc-caps);
        font-size: 1.05em;
        font-weight: 700;
    }
</style>
