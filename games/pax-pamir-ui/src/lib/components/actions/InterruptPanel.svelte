<script lang="ts">
    import { SUPPLY_RAID_COST, Capability } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { placeRow, planRow, type StoryRow } from '$lib/utils/describe.js'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import StoryParts from '../story/StoryParts.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'

    // Another player's special action, laid out and not yet carried out.
    const session = getGameSession()
    const asked = $derived(session.interrupting)
    const plan = $derived(asked?.plan)
    const empire = $derived(plan && session.gameState.getPlayerState(plan.playerId).loyalty)
    const whose: StoryRow = $derived.by(() => {
        if (!plan || !('targetId' in plan)) return []
        const ownerId = session.gameState.ownerOf(plan.targetId)?.playerId
        if (ownerId === undefined) return []
        return ownerId === session.myPlayerId
            ? ['your ']
            : [{ player: ownerId, possessive: true }, ' ']
    })
    const raid = $derived(asked?.capability === Capability.SupplyRaid)
</script>

{#if asked && plan && empire}
    <Panel>
        {#snippet prompt()}
            {session.nameOf(plan.playerId)} is about to <StoryParts
                row={planRow(plan, empire, whose)}
                live
            />.
        {/snippet}
        {#snippet detail()}
            <CardName cardId={asked.capability} live /> can stop it
            {raid ? `for ${SUPPLY_RAID_COST} rupees` : 'if one of your spies goes home'}. They still
            use up the action and pay its cost{plan && 'badal' in plan && plan.badal !== undefined
                ? `, and the ${plan.badal === 1 ? 'Badal token' : `${plan.badal} Badal tokens`} spent on it ${plan.badal === 1 ? 'is' : 'are'} gone`
                : ''}.
        {/snippet}
        {#if raid && asked.payees.length > 0}
            <PayeeChoice
                cardIds={asked.payees}
                label="Stop it, and put the last rupee on"
                onpress={(payeeId) => session.stopPlan({ payeeId })}
            />
        {:else if !raid}
            <ChoiceRow label="Stop it with the spy on">
                {#each asked.spies as spy (JSON.stringify(spy))}
                    <Choice disabled={!session.canAct} onpress={() => session.stopPlan({ spy })}
                        ><span><StoryParts row={placeRow(spy)} /></span></Choice
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#snippet buttons()}
            {#if raid && asked.payees.length === 0}
                <button
                    type="button"
                    class="pp-button"
                    disabled={!session.canAct}
                    onclick={() => session.stopPlan()}
                    >Stop it for <Rupees count={SUPPLY_RAID_COST} size={18} /></button
                >
            {/if}
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct}
                onclick={() => session.letPass()}>Let it happen</button
            >
        {/snippet}
    </Panel>
{/if}
