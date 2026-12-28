<script lang="ts">
    import { tileOf, type TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { riversOf } from '$lib/model/shores.js'
    import { groundName } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import OnTile from './OnTile.svelte'
    import Sign from './Sign.svelte'
    import TileSign from './TileSign.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()

    const title = $derived(groundName(session.gameState, session.land, tile))
    const isEmpty = $derived(
        session.gameState.goodsOn(tile).length === 0 &&
            !session.gameState.transporters.some(({ place }) => tileOf(place) === tile)
    )
</script>

<Ground {tile} label={title}>
    {#snippet sky()}
        <Houses {tile} />
        <TileSign {tile} />
        {#if session.canLookAway}
            <button
                type="button"
                class="rb-button"
                aria-label="Close {title.toLowerCase()}"
                onclick={() => session.lookAt(undefined)}><Icon name="close" size={18} /></button
            >
        {/if}
    {/snippet}
    {#if isEmpty}
        <div class="empty">
            {#if riversOf(session.land, tile).length > 0}<div class="land">
                    <OnTile {tile} />
                </div>{/if}
            <Sign>Nothing here</Sign>
        </div>
    {:else}<OnTile {tile} />{/if}
</Ground>

<style>
    .empty > :global(*) {
        position: relative;
        grid-area: 1 / 1;
    }

    .land {
        display: flex;
        place-self: stretch;
    }

    .empty {
        display: grid;
        place-items: center;
        min-height: var(--rb-strip-least, 118px);
    }

    :global(.sky:has(> .east)) .rb-button {
        margin-left: 8px;
    }

    .rb-button {
        min-width: 44px;
        order: 2;
        margin-left: auto;
        padding: 0;
    }

    :global(.rb-plot) .empty {
        flex: 1 0 auto;
    }
</style>
