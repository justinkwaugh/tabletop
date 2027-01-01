<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { getTableSession } from '../model/tableContext.svelte.js'

    // Whose turn it is, or whose bids the game waits on: named where there is one, counted where
    // there are several.
    const session = getTableSession()
    const waitedOn = $derived(session.gameState.activePlayerIds)
    // The viewer's colour to act, said where they play two.
    const colour = $derived(
        session.myFactions.length > 1 ? session.actingFaction?.color : undefined
    )
</script>

<span class="turn-words">
    {#if session.isViewingHistory}
        History
    {:else if session.gameState.result}
        End of game
    {:else if session.isMyTurn}
        {session.bidding ? 'Your bid' : 'Your turn'}{#if colour}&nbsp;({colour}){/if}
    {:else if session.bidding && waitedOn.length > 1}
        Waiting for {waitedOn.length} bids
    {:else if waitedOn.length > 0}
        {#if session.bidding}
            Waiting for <PlayerName playerId={waitedOn[0]} />
        {:else}
            <PlayerName playerId={waitedOn[0]} possessive /> turn
        {/if}
    {/if}
</span>

<style>
    .turn-words {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 700;
        color: var(--ct-gold);
    }
</style>
