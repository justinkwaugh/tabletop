<script lang="ts">
    import type { Good, Goods } from '@tabletop/roads-and-boats'
    import { byWorth } from '$lib/model/worth.js'
    import Pile from '../ui/Pile.svelte'

    let {
        goods,
        slots = 2,
        size = 40,
        verb,
        onpress
    }: {
        goods: Goods
        slots?: number
        size?: number
        verb: string
        onpress: (good: Good) => void
    } = $props()

    const piles = $derived(byWorth(goods))
</script>

<div class="crate" style:--size="{size}px" style:--slots={slots}>
    {#each { length: Math.max(slots, piles.length) } as _, index (index)}
        {@const pile = piles[index]}
        <span class="slot"
            >{#if pile}<Pile
                    good={pile.good}
                    count={pile.count}
                    {size}
                    {verb}
                    flat
                    onpress={() => onpress(pile.good)}
                />{/if}</span
        >
    {/each}
</div>

<style>
    /* Room for the numbers, which stand out over the corner of a slot. It grows downward, so that
       what stands beside it stays where it is. */
    .crate {
        display: grid;
        flex: none;
        grid-template-columns: repeat(var(--slots), var(--size));
        gap: 9px 8px;
        padding: 4px 8px 8px 4px;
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
