<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PigNames } from '$lib/utils/pigText.js'

    // Ticked, the first card of my pair declares them as it is played.
    const gameSession = getGameSession()
</script>

{#if gameSession.declarablePig !== undefined}
    <label class="pigs">
        <input type="checkbox" bind:checked={gameSession.declaresPigs} />
        {PigNames[gameSession.declarablePig]}
    </label>
{/if}

<style>
    .pigs {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.9rem;
        cursor: pointer;
    }
</style>
