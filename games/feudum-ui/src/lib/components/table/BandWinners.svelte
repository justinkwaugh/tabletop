<script lang="ts">
    import ScoreDisc from '$lib/components/pieces/ScoreDisc.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    /** R-6.3 */
    let {
        winners,
        lines,
        low = false
    }: {
        winners: readonly string[]
        lines: 1 | 2
        low?: boolean
    } = $props()

    const gameSession = getGameSession()
    let named = $derived(!low || winners.length === 1)
</script>

<div
    class="line"
    class:alone={winners.length === 1}
    class:two={lines === 2 && !low}
    class:low
    data-band-winners
>
    <span class="words" class:sr-only={low && winners.length > 0} data-band-words>End of game</span>
    {#if winners.length > 0}
        <span class="sr-only">, won by </span>
    {/if}
    <span class="winners">
        {#each winners as playerId, index (playerId)}
            {@const name = gameSession.getPlayerName(playerId)}
            {#if index > 0}
                <span class="sr-only">{index === winners.length - 1 ? ' and ' : ', '}</span>
            {/if}
            <span class="winner" title={name} data-band-winner={name}>
                <ScoreDisc paint={gameSession.paintOf(playerId)} laurelled size={low ? 22 : 28} />
                <span class={named ? 'name' : 'sr-only'}>{name}</span>
            </span>
        {/each}
    </span>
</div>

<style>
    .line {
        position: relative;
        display: flex;
        width: 100%;
        height: 100%;
        align-items: center;
        gap: 0 8px;
        white-space: nowrap;
    }

    .words {
        flex: none;
        line-height: 1;
    }

    .two {
        height: auto;
        flex-wrap: wrap;
        padding-top: 4px;
    }

    .two .words {
        line-height: 26px;
    }

    .low {
        padding-left: 2px;
    }

    .winners {
        display: flex;
        min-width: 0;
        max-width: 100%;
        align-items: center;
        gap: 6px;
        line-height: 1.2;
    }

    .winner {
        display: flex;
        min-width: 0;
        align-items: center;
        gap: 5px;
    }

    .winner > :global(svg) {
        flex: none;
    }

    .name {
        overflow: hidden;
        max-width: 112px;
        text-overflow: ellipsis;
    }

    .alone:not(.two) .name {
        max-width: 130px;
    }

    .line.low .name {
        max-width: 80px;
    }
</style>
