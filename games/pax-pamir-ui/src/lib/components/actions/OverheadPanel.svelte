<script lang="ts">
    import { Headline, cardName } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'

    const session = getGameSession()
    const plan = $derived(session.overhead)
    const partly = $derived(plan !== undefined && plan.count < plan.held.length)
    const ready = $derived(
        plan !== undefined &&
            plan.kept.length === plan.count &&
            (plan.payees.length === 0 || plan.payeeId !== undefined)
    )
</script>

{#if plan}
    <Panel>
        {#snippet prompt()}
            <CardName cardId={Headline.IncreasingOverhead} live />: pay a rupee for each of your
            capabilities.
        {/snippet}
        {#snippet detail()}
            {#if partly}
                You can pay for {plan.count} of the {plan.held.length}. Choose
                {plan.count === 1 ? 'the one' : 'those'} you keep, and the others are discarded.
            {/if}
        {/snippet}
        {#if partly}
            <ChoiceRow label="Keep">
                {#each plan.held as capability (capability)}
                    {@const kept = plan.kept.includes(capability)}
                    <Choice
                        chosen={kept}
                        disabled={!session.canAct || (!kept && plan.kept.length === plan.count)}
                        onpress={() => session.press({ kind: PressKind.Keep, capability })}
                        >{cardName(capability)}</Choice
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#if plan.payees.length > 0}
            <PayeeChoice
                cardIds={plan.payees}
                chosenId={plan.payeeId ?? null}
                onpress={(cardId) => session.press({ kind: PressKind.Payee, cardId })}
            />
        {/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || !ready}
                onclick={() => session.sendOverhead()}
                >Pay <Rupees count={plan.count} size={18} /></button
            >
        {/snippet}
    </Panel>
{/if}
