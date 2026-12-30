<script lang="ts">
    import { countIn, tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Pile from '../ui/Pile.svelte'
    import Crate from './Crate.svelte'
    import Ground from './Ground.svelte'
    import Sign from './Sign.svelte'
    import WonderPeek from './WonderPeek.svelte'

    const session = getGameSession()
    const { wonder } = session

    const tile = $derived(session.me?.home && tileOf(session.me.home))
    const slots = $derived(
        Math.max(1, Math.min(wonder.cost, wonder.stock.length, session.compact ? 3 : 4))
    )
</script>

<Ground {tile} label="Goods for the wonder">
    {#snippet sky()}{#if session.onStrip}<WonderPeek />{/if}{/snippet}
    <div class="offering">
        <div class="stock">
            {#each wonder.stock as { good, count } (good)}
                {@const left = count - countIn(wonder.offering, good)}
                <Pile
                    {good}
                    count={Math.max(1, left)}
                    size={42}
                    verb="Pay"
                    can={left > 0}
                    onpress={() => wonder.give(good)}
                />
            {:else}<Sign
                    >There are no {wonder.planned.length > 0 ? 'more ' : ''}goods at your home</Sign
                >{/each}
        </div>
        {#if wonder.canLay}
            <div class="price">
                <Crate
                    goods={wonder.offering}
                    {slots}
                    size={38}
                    verb="Take back"
                    onpress={(good) => wonder.takeBack(good)}
                />
                <button
                    type="button"
                    class="rb-button"
                    class:ink={wonder.missing === 0 && wonder.planned.length === 0}
                    disabled={wonder.missing > 0}
                    onclick={() => wonder.lay()}>Lay a brick</button
                >
            </div>
        {/if}
    </div>
</Ground>

<style>
    .offering {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: var(--rb-strip-least, 118px);
        padding: 10px 11px 10px 9px;
    }

    .stock {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        align-content: center;
        gap: 14px 13px;
        min-width: 0;
        padding: 5px;
    }

    .price {
        display: grid;
        flex: none;
        justify-items: stretch;
        gap: 9px;
    }

    :global(.rb-plot) .offering {
        flex-direction: column;
        align-items: stretch;
        flex: 1 0 auto;
        padding: 14px 12px;
    }

    :global(.rb-plot) .stock {
        align-content: flex-start;
    }

    :global(.rb-plot) .price {
        display: flex;
        align-items: end;
        gap: 14px;
    }

    :global(.rb-plot) .price button {
        flex: 1;
    }
</style>
