<script lang="ts">
    import { isCallGameAction, type GameAction } from '@tabletop/common'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { actionResults, describeAction, withoutActor } from '$lib/utils/describeAction.js'
    import Description from './Description.svelte'

    // Each action as a line, with what it set off in softer lines under it; under a heading that
    // already names the action, only what it set off.
    // `actor`, under a heading that names the seat, drops that seat from the opening line, which
    // is theirs; later lines keep every name, since others bid and pass in between.
    let {
        actions,
        resultsOnly = false,
        actor
    }: { actions: readonly GameAction[]; resultsOnly?: boolean; actor?: string } = $props()
</script>

{#each actions as action, line (action.id)}
    {#if !resultsOnly}
        <p class="line">
            {#if isCallGameAction(action)}
                <CalledGameDescription {action} />
            {:else}
                <Description
                    description={line === 0 && actor !== undefined
                        ? withoutActor(describeAction(action), actor)
                        : describeAction(action)}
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
        line-height: 1.6;
    }

    .result {
        color: var(--wc-muted);
        font-size: 0.93em;
    }
</style>
