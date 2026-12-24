<script lang="ts">
    import { REGION_NAMES, SpecialAction, cardDefinition, cardName } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import ToolTitle from './ToolTitle.svelte'

    // Tax and Commerce both take rupees one at a time from wherever they lie.
    const session = getGameSession()
    const special = $derived(session.special)
    const plan = $derived(session.taking)
    const isTax = $derived(special?.action === SpecialAction.Tax)
    const region = $derived(special ? cardDefinition(special.cardId).region : undefined)
    const sources = $derived(plan?.sources ?? [])
</script>

{#if plan && region}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if sources.length === 0}
                {isTax
                    ? `There is nothing to tax: nobody with a ${REGION_NAMES[region]} card has rupees to spare, and none lie on its cards in the market.`
                    : 'There are no rupees on the cards in the market.'}
            {:else if plan.left > 0}
                Each press takes one rupee. You can take {plan.left}{plan.taken > 0 ? ' more' : ''}.
            {:else}
                That is all this card can take.
            {/if}
        {/snippet}
        {#if sources.length > 0}
            <ChoiceRow>
                {#each sources as { source, rupees, taken } ('cardId' in source ? source.cardId : source.playerId)}
                    <Choice
                        disabled={!session.canAct || plan.left === 0 || rupees === 0}
                        onpress={() => session.press({ kind: PressKind.Rupee, source })}
                    >
                        {#if 'cardId' in source}
                            {cardName(source.cardId)}
                        {:else}
                            <Cube playerId={source.playerId} />
                            {session.nameOf(source.playerId)}
                        {/if}
                        <Rupees count={rupees} size={16} />
                        {#if taken > 0}<span class="taken">{taken} taken</span>{/if}
                    </Choice>
                {/each}
            </ChoiceRow>
        {/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                class:quiet={plan.taken === 0}
                disabled={!session.canAct}
                onclick={() => session.sendTakings()}
            >
                {plan.taken === 0
                    ? 'Take nothing'
                    : `Take ${plan.taken} ${plan.taken === 1 ? 'rupee' : 'rupees'}`}
            </button>
        {/snippet}
    </Panel>
{/if}

<style>
    .taken {
        font-weight: 400;
        font-style: italic;
    }
</style>
