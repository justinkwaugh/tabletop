<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionResults } from '$lib/utils/describeAction.js'
    import { viewedStep } from '$lib/utils/history.js'
    import ActionDescription from './ActionDescription.svelte'
    import Description from './Description.svelte'

    const gameSession = getGameSession()

    // In History View: the step that produced the state on the table, read from its actions.
    const step = $derived(
        viewedStep(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    )
</script>

<div class="step" aria-label="This step">
    {#each step as action (action.id)}
        <p><ActionDescription {action} /></p>
        {#each actionResults(action) as result, index (index)}
            <p class="result"><Description description={result} /></p>
        {/each}
    {:else}
        <p>The game begins.</p>
    {/each}
</div>

<style>
    .step {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding-right: 160px;
        font-size: 15px;
    }

    p {
        margin: 0;
    }

    .result {
        color: var(--pr-ink-soft);
    }

    @media (max-width: 639px) {
        .step {
            padding-right: 0;
            font-size: 14px;
        }
    }
</style>
