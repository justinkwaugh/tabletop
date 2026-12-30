<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { DIMENSION_NAMES } from '@tabletop/horseless-carriage'
    import { Floater } from '@tabletop/frontend-components'
    import type { TrackCard } from '$lib/model/researchDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'

    // The markers on one card as keys a finger can press.
    let { card }: { card: TrackCard } = $props()
    const session = getGameSession()
    const { research } = session

    const title = $derived(`${DIMENSION_NAMES[card.dimension]} ${card.level} to ${card.level + 1}`)
    // A phone on its side has no height to spare over or under a card.
    const low = new MediaQuery('height < 480px')
    let floater: Floater | undefined = $state()
</script>

<Floater
    bind:this={floater}
    reference="#hc-card-{card.dimension}-{card.level}"
    placement={low.current ? 'right' : 'top'}
    offset={9}
    onClose={() => {
        if (research.openCard === card) research.openCard = undefined
    }}
>
    <div class="keys" role="dialog" aria-label={title}>
        <header>
            {title}
            <button type="button" class="close" aria-label="Close" onclick={() => floater?.close()}>
                <svg viewBox="0 0 16 16" aria-hidden="true"
                    ><path d="M2 2L14 14M14 2L2 14"></path></svg
                >
            </button>
        </header>
        {#each research.moversOn(card) as playerId (playerId)}
            {@const name = session.getPlayerName(playerId)}
            <button
                type="button"
                class="marker"
                disabled={session.busy}
                aria-label="{title} for {name}"
                onclick={() => research.advance({ ownerId: playerId, track: card.dimension })}
            >
                <BrandMark {playerId} size={32} line={11} />
                <span>{playerId === session.me?.playerId ? 'Yours' : name}</span>
            </button>
        {/each}
    </div>
</Floater>

<style>
    .keys {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 250px;
        padding: 0 10px 10px;
        border: 3px solid var(--hc-cream);
        border-radius: 7px;
        font-family: var(--hc-body);
        color: var(--hc-on-belt);
        background: var(--hc-belt);
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 42px;
        margin: 0 -10px -6px 0;
        padding-left: 3px;
        font-family: var(--hc-display);
        font-size: 17px;
    }

    .close {
        display: grid;
        place-items: center;
        width: 44px;
        height: 42px;
    }

    .close svg {
        width: 15px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
    }

    .marker {
        display: flex;
        gap: 10px;
        align-items: center;
        height: 44px;
        padding: 0 10px;
        border-radius: 4px;
        font-size: 18px;
        text-align: left;
        color: var(--hc-ink);
        background: var(--hc-cream);
    }

    .marker span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    @media (height < 700px) {
        .marker {
            height: 40px;
        }
    }

    button:focus-visible {
        outline: 3px solid var(--hc-gold);
    }
</style>
