<script lang="ts">
    import type { PlaceId, TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        crossingsOf,
        outletOf,
        riversOf,
        sidesOf,
        watersBetween,
        type Outlet,
        type Shore,
        type Sides
    } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'
    import BankSide from './BankSide.svelte'
    import Fellows from './Fellows.svelte'
    import Others from './Others.svelte'
    import River from './River.svelte'

    // Every bank with the goods and the pieces on it, and the boats on the water between.
    let {
        tile,
        shores,
        goods,
        width,
        slot
    }: {
        tile: TileId
        shores: readonly Shore[]
        goods?: number
        width: number
        slot: number
    } = $props()

    const session = getGameSession()
    const drawn = $derived({ width, slot, crates: true })
    const rivers = $derived(riversOf(session.land, tile).map(({ id }) => id))
    const waters = $derived(watersBetween(session.land, tile, shores))
    const outlet = $derived(outletOf(session.land, tile))
    // Where one river parts three banks, two of them lie on the same side of it.
    const forked = $derived(shores.length > 2 && rivers.length === 1 ? sidesOf(shores) : undefined)
    let flank = $state(0)

    const crossings = (sides: Pick<Sides, 'west' | 'east'>) =>
        crossingsOf(session.gameState, session.land, sides)
</script>

{#snippet boats(places: readonly PlaceId[])}
    <div class="boats"><Others {tile} {places} {...drawn} /><Fellows {places} /></div>
{/snippet}

{#snippet spring({ isNorth, isWest }: Outlet)}
    {#if isWest}<div class="edge"></div>{/if}
    <River leaves={isNorth ? 'north' : 'south'}>{@render boats(rivers)}</River>
    {#if !isWest}<div class="edge"></div>{/if}
{/snippet}

{#snippet bank(shore: Shore)}
    <Bank {shore} size={goods} wraps>
        {#snippet pieces({ place })}
            {@const places = rivers.length > 0 ? [place] : undefined}
            <Others {tile} {places} {...drawn} /><Fellows {places} />
        {/snippet}
    </Bank>
{/snippet}

<div class="banks" class:large={goods === undefined}>
    {#if forked}
        <BankSide {tile} shores={forked.west} {goods} {...drawn} wraps />
        <River arm={forked.arm} reach={flank} bridges={crossings(forked)}
            >{@render boats(rivers)}</River
        >
        <div class="flank" bind:clientWidth={flank}>
            <BankSide {tile} shores={forked.east} {goods} {...drawn} wraps />
        </div>
    {:else if outlet && shores.length === 1}
        {#if outlet.isWest}{@render spring(outlet)}{/if}
        {@render bank(shores[0])}
        {#if !outlet.isWest}{@render spring(outlet)}{/if}
    {:else}
        {#each shores as shore, index (shore.place)}
            {@const before = shores.slice(index - 1, index)}
            {#if index > 0}
                <River bridges={crossings({ west: before, east: [shore] })}
                    >{@render boats(waters[index - 1])}</River
                >
            {/if}
            {@render bank(shore)}
        {/each}
    {/if}
</div>

<style>
    .banks {
        display: flex;
        flex: 1 0 auto;
        align-items: stretch;
        min-width: 0;
    }

    .large {
        min-height: var(--rb-strip-least, 118px);
    }

    .edge {
        flex: 0.3 1 0;
    }

    .banks :global(.river) {
        width: auto;
        min-width: 36px;
        min-height: 0;
    }

    .flank {
        display: flex;
        flex: 1 1 0;
        min-width: 0;
    }

    .boats {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px 0 6px;
    }
</style>
