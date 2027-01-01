<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { actionResults } from '$lib/utils/describeAction.js'
    import {
        dividendLine,
        expansionHeadline,
        expansionSummary
    } from '$lib/utils/expansionSummary.js'
    import { waitingItems } from '$lib/utils/waitingStep.js'
    import ActionLines from './ActionLines.svelte'
    import Description from './Description.svelte'
    import RailroadBadge from './RailroadBadge.svelte'

    // An Expansion as the history and the waiting view write it, from its turn's actions and the
    // whole game's, in order. `summariseBids` writes each run of bids that followed (the Wabash's
    // auction) as one line, as the waiting view does.
    let {
        actions,
        game,
        summariseBids = false
    }: {
        actions: readonly GameAction[]
        game: readonly GameAction[]
        summariseBids?: boolean
    } = $props()

    const summary = $derived(expansionSummary(actions, game))
</script>

{#if summary.railroadId}
    <p class="line">
        <RailroadBadge railroadId={summary.railroadId} />
        {expansionHeadline(summary)}
    </p>
    {#if summary.builds.length > 0}
        <ul class="builds">
            {#each summary.builds as build (build.id)}
                <li>
                    <span>{build.place}</span>
                    <span class="cost">{build.cost === undefined ? '' : `$${build.cost}`}</span>
                </li>
            {/each}
            {#if !summary.running}
                <li class="total">
                    <span>Total cost</span>
                    <span class="cost">${summary.total}</span>
                </li>
            {/if}
            {#if summary.dividend}
                <li class="dividend">
                    <span>Dividend</span>
                    <span class="cost">{dividendLine(summary.dividend)}</span>
                </li>
            {/if}
        </ul>
    {/if}
{:else if summary.chose}
    <p class="line">Built nothing</p>
{/if}
{#each summary.closing as action (action.id)}
    {#each actionResults(action) as result, index (index)}
        <p class="result"><Description description={result} /></p>
    {/each}
{/each}
{#if summariseBids}
    {#each waitingItems(summary.others) as item (item.kind === 'bids' ? item.key : item.action.id)}
        {#if item.kind === 'bids'}
            <p class="line"><Description description={item.description} /></p>
        {:else}
            <ActionLines actions={[item.action]} />
        {/if}
    {/each}
{:else}
    <ActionLines actions={summary.others} />
{/if}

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

    /* Each space with its cost in a column at the right, the total under a rule, then the
       railroad's dividend before and after. */
    .builds {
        margin: 2px 0 4px;
        padding: 0 0 0 10px;
        list-style: none;
    }

    .builds li {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        line-height: 1.55;
    }

    .cost {
        font-variant-numeric: tabular-nums;
    }

    .builds .total {
        margin-top: 2px;
        padding-top: 2px;
        border-top: 1px solid var(--wc-line);
    }

    .builds .total,
    .builds .dividend {
        font-weight: 650;
    }
</style>
