<script lang="ts">
    import { BonusKind, GOOD_NAMES, ROTATIONS } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CAMPAIGN_KIND_NAMES } from '$lib/utils/art.js'
    import { TILE } from '$lib/utils/geometry.js'
    import MapTileArt from '../board/MapTileArt.svelte'
    import AdvertiseStep from './AdvertiseStep.svelte'

    const session = getGameSession()
    const bonus = $derived(session.bonus)
    const placed = $derived(session.ghost !== undefined)
    const [upright] = ROTATIONS
</script>

{#if bonus}
    <p class="fc-prompt lead">
        <span class="fc-label">Milestone</span>
        {#if bonus.kind === BonusKind.Offramp}
            First rural marketeer used: an offramp joins the town to the highway.
        {:else if bonus.kind === BonusKind.Campaign}
            First campaign manager used: a second
            {bonus.tileKind ? CAMPAIGN_KIND_NAMES[bonus.tileKind].toLowerCase() : 'campaign'}
            {bonus.good ? `for ${GOOD_NAMES[bonus.good]}` : ''} goes out with the first.
        {:else if bonus.kind === BonusKind.Mailbox}
            First new restaurant: a free mailbox goes in its block, for good.
        {:else}
            First lobbyist used: a new map tile joins the town.
        {/if}
    </p>
    {#if bonus.kind === BonusKind.Campaign || bonus.kind === BonusKind.Mailbox}
        <AdvertiseStep />
    {:else if bonus.kind === BonusKind.Offramp}
        <p class="fc-prompt">
            {placed
                ? 'The offramp is built here.'
                : 'Choose a marked place at the edge of the map, where a road ends.'}
        </p>
    {:else}
        <div class="fc-row">
            <span class="fc-label">Tile</span>
            <span class="tiles">
                {#each session.spareTiles as tileId (tileId)}
                    <button
                        type="button"
                        class="tile"
                        class:on={session.spareTile === tileId}
                        disabled={!session.canAct}
                        aria-pressed={session.spareTile === tileId}
                        aria-label="Map tile {tileId}"
                        onclick={() => session.chooseSpareTile(tileId)}
                    >
                        <svg viewBox="0 0 {TILE} {TILE}" aria-hidden="true">
                            <MapTileArt {tileId} rotation={upright} />
                        </svg>
                    </button>
                {/each}
            </span>
        </div>
        <p class="fc-prompt">
            {#if session.spareTile === undefined}
                Choose the tile to add.
            {:else if session.spots.length === 0}
                <span class="fc-warn">This tile fits nowhere at the edge of the map.</span>
            {:else if placed}
                {session.canTurn
                    ? 'Choose the place again to turn the tile.'
                    : 'The tile goes here.'}
            {:else}
                Choose a marked place beside the map.
            {/if}
        </p>
    {/if}
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .lead {
        margin: 0;
    }
    .lead .fc-label {
        margin-right: 8px;
    }
    .tiles {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .tile {
        width: 84px;
        height: 84px;
        padding: 0;
        border: 1.5px solid var(--fc-ink);
        border-radius: 4px;
        background: #fdf6e3;
        overflow: hidden;
        cursor: pointer;
    }
    .tile svg {
        display: block;
        width: 100%;
        height: 100%;
        font-family: var(--fc-caps);
    }
    .tile.on {
        outline: 3px solid var(--fc-mustard);
        outline-offset: 1px;
    }
    .tile:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    @media (max-width: 639px) {
        .tiles {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            flex: 1 1 100%;
        }
        .tile {
            width: auto;
            height: auto;
            aspect-ratio: 1;
        }
    }
</style>
