<script lang="ts">
    import {
        Capability,
        EMPIRE_ADJECTIVES,
        KOH_I_NOOR_COST,
        RECRUIT_COST,
        REGION_NAMES,
        cardName,
        hidingCost
    } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { placeRow } from '$lib/utils/describe.js'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import SpyCubes from '../pieces/SpyCubes.svelte'
    import CardName from '../story/CardName.svelte'
    import StoryParts from '../story/StoryParts.svelte'
    import Choice from './Choice.svelte'
    import DebtWarning from './DebtWarning.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import TerrorChoices from './TerrorChoices.svelte'

    // A capability in hand: what it is aimed at, and the last rupee of what it costs.
    const session = getGameSession()
    const plan = $derived(session.power)
    const empire = $derived(session.myState?.loyalty)
    const here = $derived((plan?.prey ?? []).filter(({ spy }) => spy.cardId === session.openCardId))
    const aimed = $derived(plan?.region !== undefined || plan?.cardId !== undefined)
</script>

{#if plan && empire}
    <Panel>
        {#snippet prompt()}<CardName cardId={plan.capability} live />{/snippet}
        {#snippet detail()}
            {#if session.payees.length > 0}
                {#if plan.region}
                    A tribe for {REGION_NAMES[plan.region]}, for <Rupees
                        count={plan.cost}
                        size={15}
                    />.
                {:else if plan.cardId !== undefined && plan.capability === Capability.Hiding}
                    {cardName(plan.cardId)} goes back to your hand, for <Rupees
                        count={plan.cost}
                        size={15}
                    />.
                {:else if plan.cardId !== undefined}
                    A spy for {cardName(plan.cardId)}, for <Rupees count={plan.cost} size={15} />.
                {:else}
                    It becomes active for <Rupees count={KOH_I_NOOR_COST} size={15} />.
                {/if}
                Two market cards are level for the last rupee.
            {:else if plan.release}
                {plan.prisonerId === undefined
                    ? 'Choose whose spy goes free.'
                    : `Choose the card in your tableau for ${session.nameOf(plan.prisonerId)}’s spy.`}
            {:else if plan.capability === Capability.Conscription}
                Press the region where one of your tribes becomes two {EMPIRE_ADJECTIVES[empire]} armies.
            {:else if plan.capability === Capability.GhilzaiOutreach}
                Press the region the tribe goes to, for {RECRUIT_COST} rupees.
            {:else if plan.capability === Capability.SpyRecruiter}
                Choose the card in your tableau the spy goes to, for {RECRUIT_COST} rupees.
            {:else if plan.capability === Capability.Hiding}
                Choose the card to take back into your hand, for two rupees a star.
                <DebtWarning cardIds={plan.cardIds} />
            {:else if plan.capability === Capability.Dungeon}
                Choose the spy on your cards to imprison.
            {:else if plan.terror}
                {#if !plan.terror.spy}
                    Choose the card your spy goes home from.
                {:else if plan.terror.taking.left > 0}
                    Each press removes a rupee from the game. {plan.terror.taking.taken > 0
                        ? `Choose ${plan.terror.taking.left} more.`
                        : `Choose ${plan.terror.taking.left}.`}
                {/if}
            {/if}
        {/snippet}
        {#if plan.release && plan.prisonerIds.length > 1}
            <ChoiceRow label="The spy of">
                {#each plan.prisonerIds as playerId (playerId)}
                    <Choice
                        chosen={plan.prisonerId === playerId}
                        disabled={!session.canAct}
                        onpress={() => session.press({ kind: PressKind.Player, playerId })}
                        ><Cube {playerId} />{session.nameOf(playerId)}</Choice
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#if plan.terror}
            <TerrorChoices terror={plan.terror} />
        {:else if here.length > 0}
            <ChoiceRow label="Imprison the spy of">
                {#each here as { spy, count } (`${spy.playerId}-${spy.post}`)}
                    <Choice disabled={!session.canAct} onpress={() => session.imprison(spy)}>
                        <SpyCubes playerIds={Array.from({ length: count }, () => spy.playerId)} />
                        {session.nameOf(spy.playerId)}
                        <span class="where"><StoryParts row={placeRow(spy).slice(1)} /></span>
                    </Choice>
                {/each}
            </ChoiceRow>
        {:else if plan.cardIds.length > 0 && !aimed}
            <ChoiceRow>
                {#each plan.cardIds as cardId (cardId)}
                    <Choice disabled={!session.canAct} onpress={() => session.pressCard(cardId)}
                        ><span><CardName {cardId} /></span
                        >{#if plan.capability === Capability.Hiding}<Rupees
                                count={hidingCost(session.gameState, cardId)}
                                size={16}
                            />{/if}</Choice
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#if session.payees.length > 0}
            <PayeeChoice cardIds={session.payees} onpress={(cardId) => session.sendPower(cardId)} />
        {/if}
    </Panel>
{/if}

<style>
    .where {
        font-weight: 400;
    }
</style>
