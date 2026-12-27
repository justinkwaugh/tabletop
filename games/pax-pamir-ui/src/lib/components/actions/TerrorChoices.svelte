<script lang="ts">
    import { cardName } from '@tabletop/pax-pamir'
    import type { TerrorPlan } from '$lib/model/khyberPlans.js'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import RupeeSources from './RupeeSources.svelte'
    import SpyChoices from './SpyChoices.svelte'

    // Terror Tactics: the spy that goes home, then the rupees that leave the game.
    let { terror }: { terror: TerrorPlan } = $props()

    const session = getGameSession()
    const cardIds = $derived([...new Set(terror.places.map((place) => place.cardId))])
    const removed = $derived(terror.taking.taken)
</script>

{#if !terror.spy}
    {#if session.openCardId !== undefined}
        <SpyChoices
            cardId={session.openCardId}
            label="Your spy on"
            places={terror.places}
            onpress={(place) => session.press({ kind: PressKind.PickSpy, place })}
        />
    {/if}
    <ChoiceRow>
        {#each cardIds as cardId (cardId)}
            <Choice disabled={!session.canAct} onpress={() => session.pressCard(cardId)}
                ><span><CardName {cardId} /></span></Choice
            >
        {/each}
    </ChoiceRow>
{:else}
    <p>Your spy on {cardName(terror.spy.cardId)} goes home.</p>
    <RupeeSources plan={terror.taking} verb="removed" />
    <button
        type="button"
        class="pp-button"
        disabled={!session.canAct || terror.taking.left > 0}
        onclick={() => session.sendTerror()}
        >Remove {removed}
        {removed === 1 ? 'rupee' : 'rupees'} from the game</button
    >
{/if}

<style>
    p {
        margin: 0;
        font-size: 14.5px;
        color: var(--pp-dim);
    }
</style>
