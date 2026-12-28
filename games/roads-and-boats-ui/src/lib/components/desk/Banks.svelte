<script lang="ts">
    import type { PlaceId, TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        bridgesBetween,
        forkOf,
        riversOf,
        springOf,
        watersBetween,
        type Shore,
        type Sides,
        type Spring
    } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'
    import BankSide from './BankSide.svelte'
    import Fellows from './Fellows.svelte'
    import Others from './Others.svelte'
    import River from './River.svelte'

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
    const rising = $derived(shores.length === 1 ? springOf(session.land, tile) : undefined)
    const forked = $derived(forkOf(session.land, tile, shores))
    let flank = $state(0)

    const bridgesOver = (sides: Pick<Sides, 'west' | 'east'>) =>
        bridgesBetween(session.gameState, session.land, sides)
</script>

{#snippet boats(places: readonly PlaceId[])}
    <div class="boats"><Others {tile} {places} {...drawn} /><Fellows {places} /></div>
{/snippet}

{#snippet spring({ leaves, isWest }: Spring)}
    {#if isWest}<div class="edge"></div>{/if}
    <River {leaves}>{@render boats(rivers)}</River>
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
        <River arm={forked.arm} reach={flank} bridges={bridgesOver(forked)}
            >{@render boats(rivers)}</River
        >
        <div class="flank" bind:clientWidth={flank}>
            <BankSide {tile} shores={forked.east} {goods} {...drawn} wraps />
        </div>
    {:else if rising}
        {#if rising.isWest}{@render spring(rising)}{/if}
        {@render bank(shores[0])}
        {#if !rising.isWest}{@render spring(rising)}{/if}
    {:else}
        {#each shores as shore, index (shore.place)}
            {@const before = shores.slice(index - 1, index)}
            {#if index > 0}
                <River bridges={bridgesOver({ west: before, east: [shore] })}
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
