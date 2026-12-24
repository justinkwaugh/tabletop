<script lang="ts">
    import {
        AskKind,
        EMPIRE_ADJECTIVES,
        Empire,
        REGION_NAMES,
        TargetKind,
        askProblem
    } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import Stepper from './Stepper.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const plan = $derived(session.campaign)
    const gameState = $derived(session.gameState)

    const settled = $derived((plan?.targets.length ?? 0) > 0)
    const battle = $derived(plan?.battle)
    const does = $derived(plan !== undefined && (plan.to !== undefined || settled))
    const blocked = $derived(
        plan === undefined ||
            plan.baggageProblem !== undefined ||
            (plan.payees.length > 0 && plan.payeeId === undefined)
    )

    // Whose spies could let the campaign strike past the armies.
    const informers = $derived.by(() => {
        if (!plan?.place || !battle || battle.intel || battle.defenses.armies === 0) return []
        if (settled) return []
        const { place } = plan
        const softer =
            Object.keys(battle.defenses.tribes).length > 0 ||
            Object.keys(battle.defenses.roads).length > 0
        if (!softer || !session.myPlayerId) return []
        const playerId = session.myPlayerId
        return session.informersIn(place).flatMap((otherId) => {
            const ask = { kind: AskKind.Intel, playerId: otherId, region: place } as const
            return askProblem(gameState, playerId, ask) === undefined ? [ask] : []
        })
    })
</script>

{#if plan}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if plan.musters.length === 0}
                There are no {EMPIRE_ADJECTIVES[plan.empire]} armies on the map.
            {:else if plan.from === undefined}
                Press the region your {EMPIRE_ADJECTIVES[plan.empire]} armies set out from.
            {:else if settled && plan.available.length > 0}
                Press another marked unit to eliminate it, or carry out the campaign.
            {:else if settled}
                The campaign can eliminate nothing more.
            {:else if plan.defenders.length > 1 && !plan.defender}
                Choose the empire to attack in {REGION_NAMES[plan.to ?? plan.from]}{plan.to
                    ? ', or only march'
                    : ', or press a neighboring region to march to'}.
            {:else if plan.to}
                {#if plan.available.length > 0}
                    Press the marked units in {REGION_NAMES[plan.to]} to eliminate them, or only march.
                {/if}
            {:else}
                Press a neighboring region to march to{plan.available.length > 0
                    ? `, or the marked units in ${REGION_NAMES[plan.from]} to eliminate them`
                    : ''}.
                {#if plan.musters.length > 1}
                    Press {REGION_NAMES[plan.from]} again to set out from elsewhere.
                {/if}
            {/if}
        {/snippet}

        {#if plan.to && !settled}
            <ChoiceRow label="Armies marching to {REGION_NAMES[plan.to]}">
                {#if plan.most > 1}
                    <Stepper
                        value={plan.armies}
                        least={1}
                        most={plan.most}
                        label="Armies marching"
                        onchange={(armies) => session.press({ kind: PressKind.Armies, armies })}
                    />
                {:else}
                    <b>1</b>
                {/if}
            </ChoiceRow>
        {/if}
        {#if plan.baggage > 0}
            <p class="note" class:problem={plan.baggageProblem}>
                {#if plan.baggageProblem}
                    No {EMPIRE_ADJECTIVES[plan.empire]} road leads there, and you cannot pay the {plan.baggage}
                    rupees for baggage.
                {:else}
                    Baggage costs <Rupees count={plan.baggage} size={15} />, as no {EMPIRE_ADJECTIVES[
                        plan.empire
                    ]} road leads there.
                {/if}
            </p>
        {/if}
        {#if plan.payees.length > 0}
            <PayeeChoice
                cardIds={plan.payees}
                chosenId={plan.payeeId ?? null}
                label={plan.baggage === 1 ? 'Put the rupee on' : 'Put the last rupee on'}
                onpress={(cardId) => session.press({ kind: PressKind.Payee, cardId })}
            />
        {/if}

        {#if plan.defenders.length > 1 && !settled}
            <ChoiceRow label="Against">
                {#each plan.defenders as empire (empire)}
                    <Choice
                        chosen={plan.defender === empire}
                        disabled={!session.canAct}
                        onpress={() => session.press({ kind: PressKind.Foe, empire })}
                    >
                        <EmpireFlag {empire} size={16} named adjective />
                    </Choice>
                {/each}
            </ChoiceRow>
        {/if}

        {#if battle && plan.defender && plan.available.length > 0}
            <p class="note">
                {battle.hits} more {battle.hits === 1 ? 'unit' : 'units'} can be eliminated, with
                {battle.attackers}
                {battle.attackers === 1 ? 'army' : 'armies'} in the attack.
                {#if battle.defenses.armies > 0 && !battle.intel}
                    Without a spy there the defending armies fall first.
                {/if}
                {#if plan.available.some(({ kind }) => kind === TargetKind.Army)}
                    Each army eliminated costs you one of yours.
                {/if}
            </p>
        {/if}
        {#if informers.length > 0}
            <ChoiceRow label="To strike past the armies, ask for intel from">
                {#each informers as ask (ask.playerId)}
                    <button
                        type="button"
                        class="pp-button quiet small"
                        disabled={!session.canAct}
                        onclick={() => session.ask(ask)}>{session.nameOf(ask.playerId)}</button
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#if plan.mayBoost && plan.from !== undefined}
            <ChoiceRow>
                <Choice
                    chosen={plan.boosted}
                    disabled={!session.canAct}
                    onpress={() => session.press({ kind: PressKind.Boost, boosted: !plan.boosted })}
                >
                    <EmpireFlag empire={Empire.Russian} size={15} />
                    Eliminate one more for <Rupees count={1} size={16} />
                </Choice>
            </ChoiceRow>
        {/if}

        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                class:quiet={!does}
                disabled={!session.canAct || (does && blocked)}
                onclick={() => session.sendCampaign()}
            >
                {does ? (settled ? 'Carry out the campaign' : 'March') : 'Campaign without effect'}
            </button>
        {/snippet}
    </Panel>
{/if}

<style>
    .note {
        margin: 0;
        font-size: 14px;
        line-height: 1.4;
        color: var(--pp-dim);
    }
    .problem {
        color: #f0a08c;
        font-weight: 700;
    }
</style>
