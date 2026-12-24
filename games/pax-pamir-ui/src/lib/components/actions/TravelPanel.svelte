<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { placeRow } from '$lib/utils/describe.js'
    import StoryParts from '../story/StoryParts.svelte'
    import BadalChoice from './BadalChoice.svelte'
    import Panel from './Panel.svelte'
    import SpyChoices from './SpyChoices.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const plan = $derived(session.travel)
    const moves = (count: number) => `${count} ${count === 1 ? 'move' : 'moves'}`
</script>

{#if plan}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if plan.held}
                Choose where the spy on <StoryParts row={placeRow(plan.held)} /> goes. You have {moves(
                    plan.stepsLeft
                )} left.
            {:else if plan.movable.length > 0}
                Choose {plan.legs.length > 0 ? 'another' : 'a'} card to move your spy from. You have {moves(
                    plan.stepsLeft
                )} left.
            {:else if plan.legs.length > 0}
                Your spies have gone as far as they can.
            {:else}
                You have no spy that can move.
            {/if}
        {/snippet}
        {#if session.openCardId !== undefined}
            <SpyChoices
                cardId={session.openCardId}
                label={plan.held ? 'Put the spy on' : 'Move the spy from'}
                places={plan.held ? plan.destinations.map(({ place }) => place) : plan.movable}
                onpress={(place) => session.pressSpyPlace(place)}
            />
        {/if}
        {#if plan.legs.length > 0 || plan.movable.length > 0}<BadalChoice />{/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                class:quiet={plan.legs.length === 0}
                disabled={!session.canAct || plan.held !== undefined}
                onclick={() => session.sendTravel()}
            >
                {plan.legs.length === 0 ? 'Travel without moving' : 'Finish Travel'}
            </button>
        {/snippet}
    </Panel>
{/if}
