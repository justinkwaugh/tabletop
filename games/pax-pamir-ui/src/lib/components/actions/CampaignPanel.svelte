<script lang="ts">
    import {
        AskKind,
        Capability,
        EMPIRE_ADJECTIVES,
        Empire,
        REGION_NAMES,
        TargetKind,
        askProblem,
        strikesBack
    } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import BadalChoice from './BadalChoice.svelte'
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

    // Tribes fight as armies do.
    const jihad = $derived(session.myState?.commands(Capability.Jihad) ?? false)

    // The players whose tribes shield the region as armies do.
    const shields = $derived(
        battle?.defenses.fighters.filter((id) => (battle.defenses.tribes[id] ?? 0) > 0) ?? []
    )
    const shielded = $derived((battle?.defenses.armies ?? 0) > 0 || shields.length > 0)
    const costly = $derived(
        battle !== undefined && !!plan?.available.some((target) => strikesBack(battle, target))
    )
    // One unit costs nothing under Guerrilla Warfare, but a second takes the Badal token.
    const spared = $derived(
        session.badal.spent > 0 &&
            session.toolRank - session.badal.spent === 1 &&
            session.myState?.commands(Capability.GuerrillaWarfare)
    )

    // Whose spies could let the campaign strike past the armies.
    const informers = $derived.by(() => {
        if (!plan?.place || !battle || battle.intel || !shielded) return []
        if (settled) return []
        const { place } = plan
        const softer =
            Object.keys(battle.defenses.tribes).length > shields.length ||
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
                There are no {EMPIRE_ADJECTIVES[plan.empire]} armies{jihad
                    ? ' or tribes of yours'
                    : ''}
                on the map.
            {:else if plan.from === undefined}
                Press the region your {EMPIRE_ADJECTIVES[plan.empire]} armies{jihad
                    ? ' or tribes'
                    : ''} set out from.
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
            {#if plan.most > 0}<ChoiceRow label="Armies marching to {REGION_NAMES[plan.to]}">
                    {#if plan.most > 1 || plan.mostTribes > 0}
                        <Stepper
                            value={plan.armies}
                            least={plan.tribes > 0 ? 0 : 1}
                            most={plan.most}
                            label="Armies marching"
                            onchange={(armies) => session.press({ kind: PressKind.Armies, armies })}
                        />
                    {:else}
                        <b>1</b>
                    {/if}
                </ChoiceRow>{/if}
            {#if plan.mostTribes > 0}
                <ChoiceRow label="Tribes marching with them">
                    <Stepper
                        value={plan.tribes}
                        least={plan.armies > 0 ? 0 : 1}
                        most={plan.mostTribes}
                        label="Tribes marching"
                        onchange={(tribes) => session.press({ kind: PressKind.Tribes, tribes })}
                    />
                </ChoiceRow>
            {/if}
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
                {jihad
                    ? `${battle.attackers === 1 ? 'army or tribe' : 'armies and tribes'}`
                    : battle.attackers === 1
                      ? 'army'
                      : 'armies'} in the attack.
                {#if shields.length > 0}
                    The tribes of {shields.map((id) => session.nameOf(id)).join(' and ')} fight as armies.
                {/if}
                {#if shielded && !battle.intel}
                    Without a spy there the defending {battle.defenses.armies === 0
                        ? 'tribes that fight'
                        : 'armies'} fall first.
                {/if}
                {#if battle.unscathed}
                    Under Guerrilla Warfare an army eliminated costs you nothing.
                {:else if spared}
                    Under Guerrilla Warfare one unit eliminated costs you nothing. With more, each
                    army costs you one of yours.
                {:else if costly}
                    Each army eliminated costs you one of yours.
                {/if}
            </p>
        {/if}
        {#if plan.tribeLosses.most > plan.tribeLosses.least}
            <ChoiceRow label="Tribes among the {plan.losses} you lose">
                <Stepper
                    value={plan.tribeLosses.chosen}
                    least={plan.tribeLosses.least}
                    most={plan.tribeLosses.most}
                    label="Tribes lost"
                    onchange={(tribes) => session.press({ kind: PressKind.TribesLost, tribes })}
                />
            </ChoiceRow>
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
        {#if battle}<BadalChoice />{/if}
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
