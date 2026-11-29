<script lang="ts">
    import { isCallGameAction, type GameAction } from '@tabletop/common'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionResults, describeAction } from '$lib/utils/describeAction.js'
    import { dividendRound } from '$lib/utils/history.js'
    import Description from './Description.svelte'

    // Each action as a line, with what it set off in softer lines under it; under a heading that
    // already names the action, only what it set off.
    let {
        actions,
        resultsOnly = false
    }: { actions: readonly GameAction[]; resultsOnly?: boolean } = $props()

    const gameSession = getGameSession()
</script>

{#each actions as action (action.id)}
    {#if !resultsOnly}
        <p class="line">
            {#if isCallGameAction(action)}
                <CalledGameDescription {action} />
            {:else}
                <Description
                    description={describeAction(action, {
                        round: dividendRound(gameSession.actions, action)
                    })}
                />
            {/if}
        </p>
    {/if}
    {#each actionResults(action) as result, index (index)}
        <p class="result"><Description description={result} /></p>
    {/each}
{/each}

<style>
    .line,
    .result {
        margin: 0;
        line-height: 1.7;
    }

    .result {
        color: var(--wc-ink-soft);
    }
</style>
