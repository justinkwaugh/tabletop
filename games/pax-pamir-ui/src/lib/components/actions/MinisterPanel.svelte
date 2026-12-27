<script lang="ts">
    import { REGION_NAMES } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import DebtWarning from './DebtWarning.svelte'
    import Panel from './Panel.svelte'

    // Choosing one of the player's own tableau cards to lose.
    const session = getGameSession()
    const player = $derived(session.myState)
    const cardIds = $derived([...session.pressableCards])
</script>

<Panel>
    {#snippet prompt()}
        {#if session.overthrow}
            Your last tribe in {REGION_NAMES[session.overthrow.region]} has fallen. Choose the political
            card you lose.
        {:else}
            Choose a card to discard from your tableau.
        {/if}
    {/snippet}
    {#snippet detail()}
        {#if session.trimming && player}
            It holds {player.tableauSize()} cards, and you have {player.tableau.length}.
        {/if}
        <DebtWarning {cardIds} />
    {/snippet}
    <ChoiceRow>
        {#each cardIds as cardId (cardId)}
            <Choice disabled={!session.canAct} onpress={() => session.pressCard(cardId)}
                ><span><CardName {cardId} /></span></Choice
            >
        {/each}
    </ChoiceRow>
</Panel>
