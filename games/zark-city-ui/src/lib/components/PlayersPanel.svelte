<script lang="ts">
    import { cardName, HAND_LIMIT } from '@tabletop/zark-city'
    import { PlayersPanel } from '@tabletop/card-territory-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardBadge from './CardBadge.svelte'

    // One card per colour in turn order: its hand and its stash, and, in the score's place (the
    // game has none), the starting card it has still to lay. Under them, once every card is drawn, how the game may end.
    let { onopen }: { onopen?: () => void } = $props()

    const session = getGameSession()
    const state = $derived(session.gameState)
    const factions = $derived(state.seats.map((factionId) => state.faction(factionId)))
</script>

<PlayersPanel
    {factions}
    {onopen}
    handLimit={HAND_LIMIT}
    stashCount={(factionId, size) => state.board.stash(factionId, size).length}
    labelOf={(factionId) => session.factionLabel(factionId)}
    isTurn={(factionId) => state.turnFactionId === factionId && !state.result}
>
    {#snippet side(factionId: number)}
        {@const starter = state.faction(factionId).starter}
        {#if starter !== undefined}
            <div class="starter">
                <CardBadge
                    cardId={starter}
                    dark={session.darkFaces}
                    label={`Starting card: ${cardName(starter)}`}
                />
            </div>
        {/if}
    {/snippet}
</PlayersPanel>
{#if !onopen && !state.result && state.drawableCount() === 0}
    <p class="empty">No cards are left to draw. If nobody can win, call the game to end it.</p>
{/if}

<style>
    .empty {
        margin: 6px 4px 0;
        font-size: 12px;
        color: var(--ct-ink-quiet);
    }

    .starter {
        width: 36px;
        height: 36px;
    }
</style>
