<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActorPicker from './ActorPicker.svelte'

    const session = getGameSession()
    const placed = $derived(session.spot !== undefined)
    const moving = $derived(session.movingRestaurant !== undefined)
</script>

{#if session.managers.length === 0}
    <p class="fc-prompt idle">
        No one at work today can expand the chain: that takes a local or regional manager.
    </p>
{:else}
    {#if session.managers.length > 1}
        <div class="fc-row">
            <span class="fc-label">Who</span>
            <ActorPicker staff={session.managers} chosen={session.manager} />
        </div>
    {/if}
    <div class="fc-row ask">
        <p class="fc-prompt">
            {#if !session.manager}
                Choose the manager who expands the chain.
            {:else if placed}
                {session.canTurn
                    ? 'Choose the square again to turn the restaurant around its entrance.'
                    : 'The restaurant fits only one way at this entrance.'}
            {:else if moving}
                Choose a marked square: the restaurant’s new entrance.
            {:else if session.placingRestaurant}
                Choose a marked square: the new restaurant’s entrance opens onto the road there.
            {:else if session.mayMove && session.myRestaurants.length > 0}
                Place a new restaurant, or choose one of yours on the map to move it.
            {:else}
                Place a new restaurant.
            {/if}
        </p>
        <span class="fc-row">
            {#if session.manager}
                <button
                    type="button"
                    class="fc-chip"
                    class:on={session.placingRestaurant}
                    disabled={!session.canAct || session.restaurantsLeft === 0}
                    aria-pressed={session.placingRestaurant}
                    onclick={() => session.chooseNewRestaurant()}
                    >New restaurant · {session.restaurantsLeft} left</button
                >
            {/if}
        </span>
    </div>
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .idle {
        text-align: center;
    }
</style>
