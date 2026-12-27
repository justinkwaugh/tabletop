<script lang="ts">
    import { tileOf, type TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { TERRAIN_NAMES, buildingName } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'
    import Home from '../ui/Home.svelte'
    import Banks from './Banks.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Others from './Others.svelte'
    import Sign from './Sign.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()

    const buildings = $derived(session.gameState.buildingsOn(tile))
    const title = $derived(
        buildings.length > 0
            ? buildings.map(({ type }) => buildingName(type)).join(' and ')
            : TERRAIN_NAMES[session.land.terrain(tile)]
    )
    const host = $derived(
        session.gameState.players.find(({ home }) => home !== undefined && tileOf(home) === tile)
    )
    const isEmpty = $derived(
        session.gameState.goodsOn(tile).length + session.gameState.transportersOn(tile).length === 0
    )
</script>

<Ground {tile} label={title}>
    {#snippet sky()}
        <Houses {tile} />
        <Sign
            >{title}{#if host}<Home playerId={host.playerId} size={23} />{/if}</Sign
        >
        {#if session.onStrip}
            <button
                type="button"
                class="rb-button"
                aria-label="Close {title.toLowerCase()}"
                onclick={() => session.lookAt(undefined)}><Icon name="close" size={18} /></button
            >
        {/if}
    {/snippet}
    <div class="open">
        {#if isEmpty}<span class="empty"><Sign>Nobody and nothing here</Sign></span>{:else}
            <Banks {tile} />
        {/if}
        <div class="crowd"><Others {tile} large /></div>
    </div>
</Ground>

<style>
    .open {
        display: flex;
        align-items: center;
        min-height: var(--rb-strip-least, 118px);
    }

    .crowd {
        display: flex;
        flex: none;
        align-items: flex-end;
        gap: 10px;
        max-width: 62%;
        padding: 6px 9px 8px;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .empty {
        margin: auto;
        padding-top: 18px;
    }

    .rb-button {
        min-width: 44px;
        margin-left: auto;
        padding: 0;
    }

    :global(.rb-plot) .open {
        flex-direction: column;
        align-items: stretch;
        flex: 1 0 auto;
    }

    :global(.rb-plot) .crowd {
        flex-wrap: wrap;
        max-width: none;
        margin-top: auto;
        padding: 10px 12px 16px;
        overflow: visible;
    }
</style>
