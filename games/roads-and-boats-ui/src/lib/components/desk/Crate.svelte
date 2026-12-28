<script lang="ts">
    import type { Good, Goods } from '@tabletop/roads-and-boats'
    import { byWorth } from '$lib/model/worth.js'
    import Pile from '../ui/Pile.svelte'

    // Each good has a slot of its own, or one slot is for all of a kind and counts them.
    let {
        goods,
        slots,
        size = 40,
        counted = false,
        verb,
        onpress
    }: {
        goods: Goods
        slots: number
        size?: number
        counted?: boolean
        verb: string
        onpress: (good: Good) => void
    } = $props()

    const piles = $derived(
        counted
            ? byWorth(goods)
            : byWorth(goods).flatMap(({ good, count }) =>
                  Array.from({ length: count }, () => ({ good, count: 1 }))
              )
    )
</script>

<div class="crate" class:counted style:--size="{size}px">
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

    /* Room for the numbers, which stand out over the corner of a slot. It grows downward, so that
       what stands beside it stays where it is. */
    .counted {
        display: grid;
        grid-template-columns: repeat(2, var(--size));
        gap: 9px 8px;
        padding: 4px 8px 8px 4px;
    }

    .slot {
        width: var(--size);
        height: var(--size);
        border-radius: 3px;
        background: #8f7d5c;
    }
</style>
