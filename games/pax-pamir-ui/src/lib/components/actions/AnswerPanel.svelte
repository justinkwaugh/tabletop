<script lang="ts">
    import { dearestCounterOffer, offered } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { askRow } from '$lib/utils/describe.js'
    import StoryParts from '../story/StoryParts.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import Stepper from './Stepper.svelte'

    const session = getGameSession()
    const ask = $derived(session.answering?.ask)
    const askerId = $derived(session.gameState.turnPlayerId())
    const offer = $derived(ask ? offered(ask) : 0)
    const most = $derived(ask ? dearestCounterOffer(session.gameState, ask) : 0)
    let price = $derived(offer + 1)
</script>

{#if ask}
    <Panel>
        {#snippet prompt()}
            {session.nameOf(askerId)} asks you <StoryParts row={askRow(ask)} live />.
        {/snippet}
        {#if most > offer}
            <ChoiceRow label="Or make a counter offer, which they can accept at once">
                <Stepper
                    value={price}
                    least={offer + 1}
                    {most}
                    label="Rupees you would settle for"
                    onchange={(value) => (price = value)}
                />
                <button
                    type="button"
                    class="pp-button quiet"
                    disabled={!session.canAct}
                    onclick={() => session.answer(false, price)}
                    >Offer to settle for <Rupees count={price} size={16} /></button
                >
            </ChoiceRow>
        {/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct}
                onclick={() => session.answer(true)}>Agree</button
            >
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct}
                onclick={() => session.answer(false)}>Refuse</button
            >
        {/snippet}
    </Panel>
{/if}
