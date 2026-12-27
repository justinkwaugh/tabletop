<script lang="ts">
    import type { Good, Goods } from '@tabletop/roads-and-boats'
    import { byWorth } from '$lib/model/worth.js'
    import Pile from '../ui/Pile.svelte'

    // Goods set apart to pay or to give away.
    let {
        goods,
        slots,
        size = 40,
        verb,
        onpress
    }: {
        goods: Goods
        slots: number
        size?: number
        verb: string
        onpress: (good: Good) => void
    } = $props()

    const each = $derived(
        byWorth(goods).flatMap(({ good, count }) => Array.from({ length: count }, () => good))
    )
</script>

<div class="crate" style:--size="{size}px">
    {#each { length: Math.max(slots, each.length) } as _, index (index)}
        {@const good = each[index]}
        <span class="slot"
            >{#if good !== undefined}<Pile
                    {good}
                    {size}
                    {verb}
                    flat
                    onpress={() => onpress(good)}
                />{/if}</span
        >
    {/each}
</div>

<style>
    .crate {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        gap: 3px;
        padding: 4px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        background: #b8a47f;
        box-shadow: 3px 3px 0 0 var(--rb-ink);
    }

    .slot {
        width: var(--size);
        height: var(--size);
        border-radius: 3px;
        background: #8f7d5c;
    }
</style>
