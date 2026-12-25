<script lang="ts">
    import { CalledGameEnding, nameListSeparator, winVerb } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const me = $derived(session.myPlayer?.id)
    const winners = $derived(
        session.gameState.winningPlayerIds.toSorted((a, b) => Number(b === me) - Number(a === me))
    )
</script>

{#if session.gameCall}
    <CalledGameEnding class="items-start! text-left!" />
{:else}
    {#each winners as winnerId, position (winnerId)}{session.nameOf(winnerId)}{nameListSeparator(
            position,
            winners.length
        )}{/each}
    {winners.length === 1 ? winVerb(winners[0], me) : 'share the win'}
{/if}
