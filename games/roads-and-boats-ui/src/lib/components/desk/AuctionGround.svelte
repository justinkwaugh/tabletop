<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ORDINALS } from '$lib/words/actionWords.js'
    import GoodTile from '../ui/GoodTile.svelte'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Name from '../ui/Name.svelte'
    import Pile from '../ui/Pile.svelte'
    import Stepper from '../ui/Stepper.svelte'
    import Ground from './Ground.svelte'

    const session = getGameSession()
    const { auction } = session
</script>

<Ground label="Starting goods">
    <div class="auction">
        {#if auction.filling}
            <div class="supply" role="group" aria-label="The good to add">
                {#each auction.goodsInPlay as good (good)}
                    <span class:chosen={good === auction.toAdd}
                        ><Pile
                            {good}
                            size={36}
                            flat
                            verb="Choose"
                            onpress={() => auction.chooseGood(good)}
                        /></span
                    >
                {/each}
            </div>
        {/if}
        {#each session.gameState.lots as { id, goods, position, price, bidderId }, index (id)}
            <section aria-label="Lot {index + 1}">
                <div class="lot">
                    <h2>Plays {ORDINALS[position]}</h2>
                    <GoodsRow {goods} size={28} />
                    {#if bidderId}<span class="bid"><Name playerId={bidderId} /> bid {price}</span
                        >{/if}
                </div>
                {#if auction.filling}
                    <button type="button" class="rb-button" onclick={() => auction.addTo(id)}
                        >Add <GoodTile good={auction.toAdd} size={26} flat /></button
                    >
                {:else if auction.bidding && bidderId !== session.me?.playerId}
                    <div class="offer">
                        <Stepper
                            label="Points for lot {index + 1}"
                            value={auction.priceOf(id)}
                            min={auction.lowestBidOn(id)}
                            step={auction.step}
                            onchange={(price) => auction.raise(id, price)}
                        />
                        <button type="button" class="rb-button" onclick={() => auction.bidOn(id)}
                            >Bid</button
                        >
                    </div>
                {/if}
            </section>
        {/each}
    </div>
</Ground>

<style>
    .auction {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 9px;
    }

    .supply {
        display: flex;
        flex: none;
        gap: 5px;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .supply span {
        flex: none;
        padding: 3px;
        border: 2.5px solid transparent;
        border-radius: 5px;
    }

    .supply .chosen {
        border-color: var(--rb-ink);
        background: var(--rb-ink);
    }

    section {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px 10px;
        padding: 6px 8px 8px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        background: var(--rb-paper);
    }

    .lot {
        display: flex;
        flex: 1 1 170px;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px 9px;
        min-width: 0;
    }

    h2 {
        width: 100%;
        margin: 0;
        font-size: 15.5px;
        font-weight: 800;
        line-height: 1;
    }

    .bid {
        min-width: 0;
        max-width: 100%;
        font-size: 15px;
    }

    .offer {
        display: flex;
        gap: 6px;
    }
</style>
