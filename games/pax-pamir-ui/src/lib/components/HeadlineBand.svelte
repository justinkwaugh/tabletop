<script lang="ts">
    import { cardName } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from './pieces/Rupees.svelte'

    // The Headlines whose effect lasts, and until when.
    const session = getGameSession()
    const headlines = $derived(session.gameState.headlines ?? [])
</script>

{#if headlines.length > 0}
    <div class="band" role="group" aria-label="Headlines in force" data-testid="pp-headlines">
        <span class="label">In force</span>
        {#each headlines as { cardId, rupees, left } (cardId)}
            <button type="button" onclick={() => (session.sheetCardId = cardId)}>
                <b>{cardName(cardId)}</b>
                <span class="until">
                    {#if left !== undefined}
                        for {left} more {left === 1 ? 'Headline' : 'Headlines'}
                    {:else if rupees !== undefined}
                        holds <Rupees count={rupees} size={14} />
                    {:else}
                        until a Topple
                    {/if}
                </span>
            </button>
        {/each}
    </div>
{/if}

<style>
    .band {
        display: flex;
        flex-shrink: 0;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 6px 14px;
        border-bottom: 1px solid var(--pp-edge);
        background: var(--pp-wool);
        font-size: 13.5px;
    }
    .label {
        margin-right: 2px;
        color: var(--pp-dim);
    }
    button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 28px;
        padding: 2px 9px;
        border-radius: 3px;
        background: #7c1f22;
        color: #fff;
        cursor: pointer;
    }
    button:hover {
        background: #93282b;
    }
    .until {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }
    @media (max-width: 639px) {
        .band {
            padding: 5px 9px;
        }
    }
</style>
