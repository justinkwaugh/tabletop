<script lang="ts">
    import { Capability, cardName } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const sources = $derived(session.earned)
    const market = $derived(session.gameState.market.flat())
    const offered = $derived.by(() => {
        if (!sources || sources.playerIds.length === 0) return 'market card'
        return sources.cardIds.length === 0 ? 'player' : 'player or market card'
    })
</script>

{#if sources}
    <Panel>
        {#snippet prompt()}
            {session.earnedBy === Capability.ClaimOfAncientLineage
                ? `${cardName(session.earnedBy)}: you started your turn without rupees.`
                : 'Two discards earned you a rupee.'}
            Choose the {offered} to take
            {session.earnedBy === Capability.ClaimOfAncientLineage ? 'one' : 'it'} from.
        {/snippet}
        <ChoiceRow>
            {#each sources.playerIds as playerId (playerId)}
                <Choice disabled={!session.canAct} onpress={() => session.takeRupee({ playerId })}>
                    <Cube {playerId} />
                    {session.nameOf(playerId)}
                    <Rupees count={session.gameState.getPlayerState(playerId).rupees} size={16} />
                </Choice>
            {/each}
            {#each sources.cardIds as cardId (cardId)}
                <Choice disabled={!session.canAct} onpress={() => session.takeRupee({ cardId })}>
                    <span><CardName {cardId} /></span>
                    <Rupees
                        count={market.find((card) => card?.cardId === cardId)?.rupees ?? 0}
                        size={16}
                    />
                </Choice>
            {/each}
        </ChoiceRow>
    </Panel>
{/if}
