<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { viewedStep } from '$lib/utils/history.js'
    import ActionLines from './ActionLines.svelte'

    const gameSession = getGameSession()

    // In History View: the step that produced the state on the table, read from its actions.
    const step = $derived(
        viewedStep(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    )
</script>

<div class="step" aria-label="This step">
    {#if step.length > 0}
        <ActionLines actions={step} />
    {:else}
        <p>The game begins.</p>
    {/if}
</div>

<style>
    .step {
        padding: 10px 14px;
        font-size: 15px;
    }

    p {
        margin: 0;
    }

    @media (max-width: 639px) {
        .step {
            padding: 8px 10px;
            font-size: 14px;
        }
    }
</style>
