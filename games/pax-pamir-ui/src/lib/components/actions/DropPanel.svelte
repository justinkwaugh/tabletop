<script lang="ts">
    import { Headline } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'

    // Half a hand to discard, of the player's own choice.
    const session = getGameSession()
    const hand = $derived(session.myState?.hand ?? [])
    const due = $derived(session.dropping ?? 0)
</script>

<Panel>
    {#snippet prompt()}
        <CardName cardId={Headline.ConfidenceFailure} live />: choose {due}
        {due === 1 ? 'card' : 'cards'} of your hand to discard.
    {/snippet}
    <ChoiceRow>
        {#each hand as cardId (cardId)}
            <Choice
                chosen={session.shed.includes(cardId)}
                disabled={!session.pressableCards.has(cardId)}
                onpress={() => session.pressCard(cardId)}><span><CardName {cardId} /></span></Choice
            >
        {/each}
    </ChoiceRow>
    {#snippet buttons()}
        <button
            type="button"
            class="pp-button"
            disabled={!session.canAct || session.shed.length !== due}
            onclick={() => session.shedHand()}>Discard {due === 1 ? 'it' : `${due} cards`}</button
        >
    {/snippet}
</Panel>
