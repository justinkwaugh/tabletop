<script lang="ts">
    import type { Snippet } from 'svelte'
    import { TRANSPORTER_NAMES, tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Shore } from '$lib/model/shores.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { bankName } from '$lib/words/landWords.js'
    import GoodTile from '../ui/GoodTile.svelte'
    import LoadPile from './LoadPile.svelte'

    let {
        shore,
        choosable = false,
        rows = 2,
        size: wanted,
        wraps = false,
        pieces
    }: {
        shore: Shore
        choosable?: boolean
        rows?: 1 | 2
        size?: number
        wraps?: boolean
        pieces?: Snippet<[Shore]>
    } = $props()

    const session = getGameSession()
    const { cargo, movement } = session

    const { place } = $derived(shore)
    const isReached = $derived(cargo.reaches(shore))
    const size = $derived((isReached ? undefined : wanted) ?? (session.compact ? 44 : 48))
    const isChosen = $derived(place === cargo.ground)
    const name = $derived(bankName(session.land, tileOf(place), place) ?? 'Ground')
    const side = $derived(name.replace(' bank', ''))
    const isAsked = $derived(choosable && isReached)
    const landing = $derived(movement.unloads.find(({ at }) => at.place === place))
    // Drawn side by side, but one lies above the other on the map.
    const isNamed = $derived(!isAsked && ['North', 'South'].includes(side))
</script>

<div class="bank" class:wraps class:far={cargo.hand !== undefined && !isReached}>
    {#if isNamed}<div class="name"><small>{side}</small></div>{/if}
    {#if isAsked && landing && cargo.passenger}
        <button
            type="button"
            class="here"
            aria-label="Unload the {TRANSPORTER_NAMES[
                cargo.passenger.kind
            ]} on the {name.toLowerCase()}"
            onclick={() => movement.goTo(landing)}>Unload {side.toLowerCase()}</button
        >
    {:else if isAsked}
        <button
            type="button"
            class="here"
            aria-pressed={isChosen}
            aria-label="{movement.isFlying
                ? 'Drop and land'
                : 'Unload'} on the {name.toLowerCase()}"
            onclick={() => cargo.standOn(place)}
            >{movement.isFlying ? name : `Unload ${side.toLowerCase()}`}</button
        >
    {/if}
    <div class="lie" class:one={rows === 1}>
        {#each shore.piles as pile (`${pile.place} ${pile.good}`)}
            {#if cargo.hand && isReached}
                <LoadPile from={pile.place} good={pile.good} count={pile.count} {size} />
            {:else}
                <span class="still" title={goodName(pile.good, pile.count)}
                    ><GoodTile good={pile.good} count={pile.count} {size} /></span
                >
            {/if}
        {/each}
    </div>
    {@render pieces?.(shore)}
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
        gap: 14px 13px;
    }

    .lie.one {
        grid-template-rows: 44px;
    }

    .wraps {
        flex: 1 1 0;
        flex-flow: row wrap;
        align-content: flex-start;
        justify-content: flex-start;
        gap: 9px 10px;
        min-width: 0;
        padding: 10px 6px 11px 9px;
    }

    .wraps .lie {
        display: flex;
        flex-wrap: wrap;
        gap: 9px 10px;
    }

    .wraps .lie:empty {
        display: none;
    }

    .name {
        display: flex;
        flex: none;
    }

    .wraps .name {
        flex-basis: 100%;
    }

    small {
        padding: 2px 5px 3px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 13px;
        font-weight: 700;
        line-height: 1;
        background: var(--rb-paper);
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
        padding: 14px 12px 12px;
    }

    :global(.rb-plot) .wraps {
        flex: 1 1 0;
        padding: 14px 9px 12px 10px;
    }

    :global(.rb-plot) .bank:not(.wraps) .lie {
        grid-auto-flow: row;
        grid-template-rows: none;
        grid-template-columns: repeat(auto-fill, 48px);
        gap: 14px 12px;
        width: 100%;
    }
</style>
