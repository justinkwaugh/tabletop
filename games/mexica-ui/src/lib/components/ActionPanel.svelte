<script lang="ts">
    import { tokenSize } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, latestEntry } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import WinnerLine from './WinnerLine.svelte'
    import { axisButtons } from '$lib/model/axisButtons.js'

    let { phone }: { phone: boolean } = $props()

    const session = getGameSession()

    // What two lines hold on a phone.
    const PHONE_LETTERS = 78

    const acting = $derived(
        !session.isViewingHistory && (session.canChooseStart || session.isActing)
    )
    const foundingSize = $derived(
        session.foundingToken === undefined ? undefined : tokenSize(session.foundingToken)
    )
    const lastEntry = $derived(latestEntry(historyEntries(session.actions)))
    const tool = $derived(session.tool)
    const singles = $derived(session.gameState.singleCanalsLeft())
    const axisChoices = $derived(axisButtons(session.axisChoices, session.view))
</script>

<!-- One line under the title: the prompt on your turn, the last move while you wait or look back,
     the winner at the end. -->
<div class="panel">
    {#if session.ended}
        <WinnerLine />
    {:else if !acting}
        {#if lastEntry}
            <div class="last" class:phone>
                <HistoryEntryLine entry={lastEntry} letters={phone ? PHONE_LETTERS : undefined} />
            </div>
        {:else}
            {session.isViewingHistory ? 'The game begins' : 'Waiting for the first player'}
        {/if}
    {:else if session.canChooseStart}
        Choose a palace space to start
    {:else if session.axisChoices.length > 1}
        Choose a direction
        {#each axisChoices as { axis, label } (axis)}<button
                type="button"
                class="inline"
                onclick={() => session.chooseAxis(axis)}>{label}</button
            >{/each}
    {:else if tool === 'canal' && session.chosenCell !== undefined && session.canDigChosenAlone}
        Choose another, or this again
    {:else if tool === 'canal' && session.chosenCell !== undefined}
        Choose the second space
    {:else if tool === 'canal' && !session.canDigDouble}
        Choose a space to dig
    {:else if tool === 'canal' && singles > 0}
        Choose 2 spaces, or 1 twice
    {:else if tool === 'canal'}
        Choose 2 adjacent spaces
    {:else if tool === 'bridge'}
        Choose a canal to bridge
    {:else if tool === 'moveBridge'}
        {session.chosenCell === undefined ? 'Choose a bridge to move' : 'Choose where it goes'}
    {:else if tool === 'found'}
        Choose a space for the token
    {:else if typeof tool === 'number'}
        Choose a space for the temple
    {:else if foundingSize !== undefined}
        <button type="button" class="inline first" onclick={() => session.pickTool('found')}
            >Found</button
        >
        a district of {foundingSize}, or move
    {:else}
        {session.apAvailable === 0 ? 'No action points left' : 'Move, or choose a piece'}
    {/if}
</div>

<style>
    .panel {
        font-size: var(--prompt-size, clamp(13.5px, 4vw, 15.5px));
        font-weight: 700;
        line-height: 1.18;
        text-wrap: pretty;
    }

    /* Two lines take the place of the prompt and the action points, so the board stays put. */
    .last.phone {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
    }

    .inline {
        margin-left: 4px;
        padding: 0 9px 1px;
        border-radius: 5px;
        color: var(--mx-ink);
        background: var(--mx-panel-inset);
        box-shadow:
            inset 0 0 0 1.5px var(--mx-toggle-on),
            0 2px 0 rgb(60 40 20 / 0.25);
    }

    .inline.first {
        margin: 0 2px 0 0;
    }

    @media (hover: hover) {
        .inline:hover {
            background: var(--mx-plaster-light);
        }
    }
</style>
