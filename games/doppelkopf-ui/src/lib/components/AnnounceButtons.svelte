<script lang="ts">
    import { fewestCards } from '@tabletop/doppelkopf'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { callName } from '$lib/utils/sideText.js'

    // The next call my side may make, and behind "Higher" those it may skip to.
    const gameSession = getGameSession()
    const id = $props.id()
    const calls = $derived(gameSession.availableCalls)
    const side = $derived(gameSession.mySide)
    const cardsInHand = $derived(gameSession.myPlayerState?.handCount ?? 0)
    const lastChance = $derived(
        calls[0] !== undefined &&
            cardsInHand <= fewestCards(calls[0], gameSession.gameState.announcingHandSize())
    )
    // Every change to what may be said closes it again.
    let showsHigher = $derived.by(() => {
        void calls
        return false
    })
</script>

{#if side !== undefined && calls.length > 0}
    <div class="announce" role="group" aria-labelledby={id}>
        <span {id} class="label">Announce:</span>
        {#each showsHigher ? calls : calls.slice(0, 1) as call (call)}
            <button type="button" class="choice" onclick={() => gameSession.announce(call)}
                >{callName(side, call)}</button
            >
        {/each}
        {#if calls.length > 1}
            <button
                type="button"
                class="choice quiet"
                aria-expanded={showsHigher}
                onclick={() => (showsHigher = !showsHigher)}>{showsHigher ? 'Less' : 'Higher…'}</button
            >
        {/if}
        {#if lastChance}<span class="note">Last chance before your next card</span>{/if}
    </div>
{/if}

<style>
    .announce {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }

    .label {
        font-size: 0.85rem;
        opacity: 0.8;
    }

    .choice::first-letter {
        text-transform: uppercase;
    }

    .quiet {
        border-style: dashed;
    }

    .note {
        color: #f2c94c;
        font-size: 0.8rem;
    }
</style>
