<script lang="ts">
    import { GENRES, PRE_RELEASE_PROFIT, tileDefinition } from '@tabletop/cannes'
    import type { Deed } from '$lib/history/turnLog.js'
    import { itemName } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'
    import Name from '../ui/Name.svelte'
    import StockRow from '../ui/StockRow.svelte'
    import Ticket from '../ui/Ticket.svelte'
    import TileArt from '../ui/TileArt.svelte'

    let { deed }: { deed: Deed } = $props()

    const times = (count: number, one: string) => (count === 1 ? `a ${one}` : `${count} ${one}s`)
</script>

{#if deed.kind === 'laid'}
    laid{' '}{#each deed.tiles as { tileId, turns, stored } (tileId)}<span class="tile"
            ><TileArt {tileId} {turns} size={34} />{#if deed.tiles.length === 1}
                {tileDefinition(tileId).name.toLowerCase()}{/if}{#if stored}
                from the schedule{/if}</span
        >{/each}
{:else if deed.kind === 'stored'}
    stored <span class="tile"
        ><TileArt tileId={deed.tileId} size={34} />{tileDefinition(
            deed.tileId
        ).name.toLowerCase()}</span
    >
{:else if deed.kind === 'ship'}
    {deed.ship === 'arrived'
        ? 'brought the pirate ship to the second party'
        : 'joined the parties, and the pirate ship left'}
{:else if deed.kind === 'rods'}
    {#if deed.placed > 0}placed {times(
            deed.placed,
            'rod'
        )}{/if}{#if deed.placed > 0 && deed.moved > 0}{' '}and
    {/if}{#if deed.moved > 0}moved {times(deed.moved, 'rod')}{/if}
{:else if deed.kind === 'took'}
    took{' '}<StockRow stock={deed.goods} />
{:else if deed.kind === 'made'}
    made{' '}<StockRow stock={deed.goods} />
{:else if deed.kind === 'cigars'}
    placed {times(deed.count, 'cigar')}
{:else if deed.kind === 'treated'}
    treated the reviewer: <ItemArt item={deed.genre} size={28} />
    +{deed.count}
{:else if deed.kind === 'released'}
    released{' '}{#each GENRES as genre (genre)}{#if deed.movies[genre] > 0}<span class="movie"
                ><ItemArt item={genre} count={deed.movies[genre]} size={36} /></span
            >{/if}{/each}for <Ticket profit={deed.profit} />
{:else if deed.kind === 'showed'}
    showed a pre-release with <ItemArt item={deed.good} size={26} />
    {itemName(deed.good)} for <Ticket profit={PRE_RELEASE_PROFIT} />
{:else if deed.kind === 'sailed'}
    {#if deed.captainId}<Name playerId={deed.captainId} /> sent the pirate ship to{:else}the pirate
        ship sailed to{/if}
    <TileArt tileId={deed.tileId} size={34} />
{:else}
    threw away{' '}<StockRow stock={deed.goods} />
{/if}

<style>
    .tile {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-right: 5px;
        vertical-align: middle;
    }

    .movie {
        margin-right: 9px;
    }
</style>
