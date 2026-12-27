<script lang="ts">
    import { MODE_NAMES } from '$lib/utils/cardText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import DebtWarning from './DebtWarning.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const ready = $derived(session.kept.every(({ chosen }) => chosen !== undefined))
    const only = $derived(session.contested.length === 1 ? session.contested[0] : undefined)
</script>

<Panel>
    {#snippet prompt()}
        {#if only}
            Choose the {MODE_NAMES[only.mode]} card that stays in your tableau.
        {:else}
            Choose one card of each kind to stay in your tableau.
        {/if}
    {/snippet}
    {#snippet detail()}
        {only?.cardIds.length === 2 ? 'The other goes' : 'The others go'} back to your hand. After that
        you may discard from your hand.
        <DebtWarning cardIds={session.contested.flatMap(({ cardIds }) => cardIds)} />
    {/snippet}
    {#each session.contested as { mode, cardIds, chosen } (mode)}
        <ChoiceRow label={only ? undefined : MODE_NAMES[mode]}>
            {#each cardIds as cardId (cardId)}
                <Choice
                    chosen={chosen === cardId}
                    disabled={!session.canAct}
                    onpress={() => session.pressCard(cardId)}
                    ><span><CardName {cardId} /></span></Choice
                >
            {/each}
        </ChoiceRow>
    {/each}
    {#snippet buttons()}
        {#if !only}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || !ready}
                onclick={() => session.keepCards()}>Keep them</button
            >
        {/if}
    {/snippet}
</Panel>
