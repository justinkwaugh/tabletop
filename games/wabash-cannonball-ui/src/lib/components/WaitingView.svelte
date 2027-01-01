<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lastStep } from '$lib/utils/history.js'
    import { waitingLine } from '$lib/utils/waiting.js'
    import { isExpansionStep, waitingItems } from '$lib/utils/waitingStep.js'
    import ActionLines from './ActionLines.svelte'
    import Description from './Description.svelte'
    import ExpansionLines from './ExpansionLines.svelte'

    const gameSession = getGameSession()

    // The last step (a turn in progress shows all of it) in short: an Expansion as the history
    // writes it, and each run of bids as one line; then who is being waited on.
    const game = $derived(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    const step = $derived(lastStep(game))
    const line = $derived(
        waitingLine(gameSession.gameState, (playerId) => gameSession.getPlayerName(playerId))
    )
</script>

<div class="waiting-view">
    {#if step.length > 0}
        <div class="last">
            {#if isExpansionStep(step)}
                <ExpansionLines actions={step} {game} summariseBids />
            {:else}
                {#each waitingItems(step) as item (item.kind === 'bids' ? item.key : item.action.id)}
                    {#if item.kind === 'bids'}
                        <p class="bids"><Description description={item.description} /></p>
                    {:else}
                        <ActionLines actions={[item.action]} />
                    {/if}
                {/each}
            {/if}
        </div>
    {/if}
    {#if line}
        <p class="waiting">{line}</p>
    {/if}
</div>

<style>
    /* Centred in the box: the last step, then a hairline, then who is being waited on. */
    .waiting-view {
        padding: 8px 14px 10px;
        font-size: 14px;
        text-align: center;
    }

    .last {
        border-bottom: 1px solid var(--wc-line);
        padding-bottom: 4px;
    }

    .bids {
        margin: 0;
        line-height: 1.6;
    }

    /* An Expansion's spaces and their costs as a narrow centred column, not across the box. */
    .last :global(.builds) {
        max-width: 280px;
        margin-inline: auto;
        padding-left: 0;
        text-align: left;
    }

    .waiting {
        margin: 0;
        padding-top: 6px;
        color: var(--wc-ink-soft);
        font-size: 15px;
    }

    @media (max-width: 639px) {
        .waiting-view {
            padding: 6px 10px 8px;
            font-size: 13px;
        }
    }
</style>
