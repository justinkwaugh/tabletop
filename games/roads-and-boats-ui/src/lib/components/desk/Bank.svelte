<script lang="ts">
    import { tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Shore } from '$lib/model/shores.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { bankName } from '$lib/words/landWords.js'
    import GoodTile from '../ui/GoodTile.svelte'
    import LoadPile from './LoadPile.svelte'

    let {
        shore,
        choosable,
        rows = 2
    }: { shore: Shore; choosable: boolean; rows?: 1 | 2 } = $props()

    const session = getGameSession()
    const { cargo } = session

    const size = $derived(session.compact ? 44 : 48)
    const isReached = $derived(cargo.reaches(shore))
    const place = $derived(
        shore.places.find((candidate) => cargo.banks.includes(candidate)) ?? shore.places[0]
    )
    const isChosen = $derived(shore.places.some((candidate) => candidate === cargo.ground))
</script>

<div class="bank" class:far={cargo.hand !== undefined && !isReached}>
    {#if choosable && isReached}
        <button
            type="button"
            class="here"
            aria-pressed={isChosen}
            aria-label="Unload on the {bankName(session.land, tileOf(place), place)?.toLowerCase()}"
            onclick={() => cargo.standOn(place)}>Unload here</button
        >
    {/if}
    <div class="lie" class:one={rows === 1}>
        {#each shore.piles as pile (`${pile.place} ${pile.good}`)}
            {#if cargo.hand}
                <LoadPile from={pile.place} good={pile.good} count={pile.count} {size} />
            {:else}
                <span class="still" title={goodName(pile.good, pile.count)}
                    ><GoodTile good={pile.good} count={pile.count} {size} /></span
                >
            {/if}
        {/each}
    </div>
</div>

<style>
    .bank {
        display: flex;
        flex: 1 0 auto;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 9px;
        min-width: 52px;
        padding: 9px 8px 12px;
    }

    .far {
        opacity: 0.6;
    }

    .lie {
        display: grid;
        grid-auto-columns: 44px;
        grid-auto-flow: column;
        grid-template-rows: repeat(2, 44px);
        gap: 12px 13px;
    }

    .lie.one {
        grid-template-rows: 44px;
    }

    .here {
        min-height: 34px;
        padding: 0 7px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 14.5px;
        font-weight: 800;
        line-height: 1;
        white-space: nowrap;
        background: var(--rb-board);
        touch-action: manipulation;
    }

    .here[aria-pressed='true'] {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    :global(.rb-plot) .bank {
        flex: 1;
        justify-content: flex-start;
        padding: 14px 12px 8px;
    }

    :global(.rb-plot) .lie {
        grid-auto-flow: row;
        grid-template-rows: none;
        grid-template-columns: repeat(auto-fill, 48px);
        gap: 13px 11px;
        width: 100%;
    }
</style>
