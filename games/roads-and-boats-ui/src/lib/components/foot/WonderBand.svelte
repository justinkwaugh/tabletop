<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { joined } from '$lib/words/goodWords.js'
    import Segments from '../ui/Segments.svelte'

    const session = getGameSession()
    const { wonder } = session

    const { laidFirst, trouble, planned } = $derived(wonder)
</script>

{#if wonder.open && (laidFirst || trouble || wonder.canBeForestalled)}
    <div class="band" class:bar={session.compact}>
        {#if laidFirst || trouble}
            <p>
                {#if laidFirst}
                    <b
                        >{joined(
                            laidFirst.playerIds.map((playerId) => session.getPlayerName(playerId))
                        )}</b
                    >
                    laid {laidFirst.count === 1 ? 'a brick' : `${laidFirst.count} bricks`} before you.
                {/if}
                {#if trouble === 'price'}Every brick now costs one good more.
                {:else if trouble}The goods for {planned.length > 0
                        ? 'your other bricks'
                        : 'what you planned'} are gone.
                {/if}
            </p>
        {/if}
        {#if wonder.canBeForestalled}
            <Segments
                label="If somebody lays first"
                options={[true, false]}
                chosen={wonder.asksFirst}
                name={(asks) => (asks ? 'Ask me' : 'Lay anyway')}
                onchoose={(asks) => wonder.askFirst(asks)}
            />
        {/if}
    </div>
{/if}

<style>
    .band {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        gap: 6px 14px;
        align-items: center;
        padding: 8px;
        border-top: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
    }

    .bar {
        justify-content: center;
    }

    p {
        margin: 0;
        padding: 3px 4px;
        font-size: 16px;
        font-weight: 700;
        line-height: 1.2;
        text-wrap: balance;
    }

    b {
        font-weight: 800;
    }
</style>
