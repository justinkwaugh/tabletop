<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
</script>

<div class="fc-panel">
    <div class="fc-row ask">
        <p class="fc-prompt">
            {#if session.spot}
                {session.canTurn
                    ? 'Choose the square again to turn the restaurant around its entrance.'
                    : 'The restaurant fits only one way at this entrance.'}
            {:else}
                Choose a marked square: your first restaurant’s entrance opens onto the road there.
            {/if}
        </p>
        <span class="fc-row">
            {#if session.mayPass}
                <button
                    type="button"
                    class="fc-button quiet"
                    disabled={!session.canAct}
                    onclick={() => session.passFirstRestaurant()}>Wait</button
                >
            {/if}
            <button
                type="button"
                class="fc-button"
                disabled={!session.canAct || !session.spot}
                onclick={() => session.placeRestaurant()}>Open here</button
            >
        </span>
    </div>
    {#if session.mayPass}
        <p class="fc-soft note">
            If you wait, you place your restaurant after everyone else. You can only wait once.
        </p>
    {/if}
</div>

<style>
    .note {
        margin: 0;
        font-size: 13.5px;
    }
</style>
