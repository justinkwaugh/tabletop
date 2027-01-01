<script lang="ts">
    import ActionDescription from '$lib/components/ActionDescription.svelte'
    import type { HistoryLine } from '$lib/model/historyLines.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PartPicture from './PartPicture.svelte'
    import RowParts from './RowParts.svelte'

    let {
        line,
        viewerId,
        size
    }: { line: HistoryLine; viewerId: string | undefined; size: number } = $props()

    const gameSession = getGameSession()
</script>

<span class="line">
    {#each line.actions as { action, picture, seat } (action.id)}
        {#if picture}
            {@const name = gameSession.actionName(action, viewerId)}
            <span class="told" role="img" aria-label={name} data-action-line={name}>
                {#if seat}<PartPicture part={{ kind: 'seat', playerId: seat }} {size} />{/if}
                {#if picture.card}<PartPicture part={picture.card} {size} />{/if}
                <span class="rows">
                    {#each picture.rows as row, at (at)}
                        <RowParts {row} {size} />
                    {/each}
                </span>
            </span>
        {:else}
            <span class="words"><ActionDescription {action} {viewerId} /></span>
        {/if}
    {/each}
</span>

<style>
    .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        text-align: left;
    }

    .told {
        display: flex;
        min-width: 0;
        align-items: center;
        gap: 8px;
    }

    .rows {
        display: flex;
        min-width: 0;
        flex-direction: column;
        gap: 4px;
    }

    .words {
        min-width: 0;
        color: var(--feudum-text);
        font-size: 14px;
        line-height: 1.45;
        overflow-wrap: anywhere;
    }
</style>
