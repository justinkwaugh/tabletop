<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const player = $derived(session.myState)
    const count = $derived(session.shed.length)
</script>

{#if player}
    <Panel>
        {#snippet prompt()}
            Your tableau is settled. Now discard any cards you like from your hand, or none.
        {/snippet}
        {#snippet detail()}
            {#if player.hasRoomInHand()}
                {player.handSize() === Infinity
                    ? 'Your hand has no limit.'
                    : `You have ${player.hand.length} of the ${player.handSize()} your hand has room for.`}
            {:else}
                You cannot buy a card while you hold {player.handSize()} or more, and you have {player
                    .hand.length}.
            {/if}
        {/snippet}
        <ChoiceRow>
            {#each player.hand as cardId (cardId)}
                <Choice
                    chosen={session.shed.includes(cardId)}
                    disabled={!session.canAct}
                    onpress={() => session.pressCard(cardId)}
                    ><span><CardName {cardId} /></span></Choice
                >
            {/each}
        </ChoiceRow>
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct}
                onclick={() => session.shedHand()}
            >
                {count === 0
                    ? 'Keep the whole hand'
                    : `Discard ${count} ${count === 1 ? 'card' : 'cards'}`}
            </button>
        {/snippet}
    </Panel>
{/if}
