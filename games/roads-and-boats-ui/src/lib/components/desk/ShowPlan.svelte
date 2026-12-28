<script lang="ts">
    import { showNeeds, showsAt, type Transporter } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { showWords } from '$lib/words/showWords.js'
    import Home from '../ui/Home.svelte'
    import Icon from '../ui/Icon.svelte'

    // What the works on a caravan are good for, at the home of each of the others.
    let { caravan }: { caravan: Transporter } = $props()

    const session = getGameSession()

    const hosts = $derived(
        session.gameState.players
            .filter(({ playerId, home }) => home && playerId !== caravan.playerId)
            .map(({ playerId }) => {
                const { gameState } = session
                const needed = showNeeds(gameState, playerId, caravan.playerId)
                const hasShown = showsAt(gameState, playerId).some(
                    (show) => show.playerId === caravan.playerId
                )
                const counts = needed !== undefined && caravan.cargo.length >= needed
                return { playerId, needed, hasShown, counts }
            })
    )
</script>

<div class="plan" role="group" aria-label="Works an exhibition needs">
    <span>Works needed</span>
    {#each hosts as { playerId, needed, hasShown, counts } (playerId)}
        {@const words = showWords(session, playerId)}
        <span class="host" class:counts title={words}>
            <Home {playerId} size={24} />
            {#if hasShown}<Icon name="check" size={17} weight={4} /><small>shown</small>
            {:else if needed === undefined}<small>full</small>
            {:else}<b>{needed}</b>{/if}
        </span>
    {/each}
</div>

<style>
    .plan {
        display: flex;
        flex: 0 1 auto;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 11px;
        min-height: 40px;
        margin-bottom: 12px;
        padding: 4px 9px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    .host {
        display: flex;
        align-items: center;
        gap: 4px;
        color: var(--rb-quiet);
    }

    .counts {
        color: var(--rb-ink);
    }

    b {
        font: 900 22px/1 var(--rb-cut);
    }

    small {
        font-size: 14px;
    }
</style>
