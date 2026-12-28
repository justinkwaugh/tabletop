<script lang="ts">
    import type { TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { riversOf, shoresOf } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'
    import Banks from './Banks.svelte'
    import Others from './Others.svelte'

    let { tile, small = false }: { tile: TileId; small?: boolean } = $props()

    const session = getGameSession()

    const LARGE = { goods: undefined, width: 58, slot: 24 }
    const SMALL = { goods: 40, width: 50, slot: 19 }
    const SMALLEST = { goods: 34, width: 42, slot: 13 }
    const sizes = $derived(!small ? LARGE : session.compact ? SMALLEST : SMALL)
    const shores = $derived(shoresOf(session.gameState, session.land, tile))
    const hasRiver = $derived(riversOf(session.land, tile).length > 0)
    const isBare = $derived(small && shores.every(({ piles }) => piles.length === 0))
</script>

{#if hasRiver || (shores.length === 1 && !small && !session.compact)}
    <Banks {tile} {shores} {...sizes} />
{:else}
    <div class="on" class:small>
        {#if !isBare}<div class="lies">
                {#each shores as shore (shore.place)}<Bank
                        {shore}
                        size={sizes.goods}
                        wraps={small || session.compact}
                    />{/each}
            </div>{/if}
        <div class="crowd">
            <Others {tile} width={sizes.width} slot={sizes.slot} crates />
        </div>
    </div>
{/if}

<style>
    .on {
        display: flex;
        align-items: center;
        min-height: var(--rb-strip-least, 118px);
    }

    .on.small {
        align-items: stretch;
        min-height: 0;
    }

    .lies {
        display: grid;
        flex: 1;
        min-width: 0;
    }

    .crowd {
        display: flex;
        flex: none;
        align-items: flex-start;
        gap: 10px;
        max-width: 62%;
        padding: 6px 9px 8px;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .on:not(.small) .crowd {
        flex-wrap: wrap;
        max-width: 66%;
        overflow: visible;
    }

    .small .crowd {
        padding: 9px 9px 3px;
    }

    :global(.rb-plot) .on:not(.small) {
        flex: 1 0 auto;
        flex-direction: column;
        align-items: stretch;
        justify-content: space-between;
    }

    :global(.rb-plot) .on.small {
        flex: 1 0 auto;
    }

    :global(.rb-plot) .on:not(.small) .lies {
        flex: none;
    }

    :global(.rb-plot) .crowd {
        flex-wrap: wrap;
        align-content: flex-start;
        padding: 13px 12px 6px;
        overflow: visible;
    }

    :global(.rb-plot) .on:not(.small) .crowd {
        max-width: none;
        padding: 10px 12px 14px;
    }
</style>
