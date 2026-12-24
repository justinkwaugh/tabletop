<script lang="ts">
    import {
        CAPABILITY_CARDS,
        Capability,
        CapabilityKind,
        KOH_I_NOOR_COST,
        asCapability,
        asHeadline
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Choice from '../actions/Choice.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import OrderChoice from './OrderChoice.svelte'

    // What the player can do now with a Headline or a Capability: the two ways to buy it, or, once
    // it is theirs, what it lets them do.
    let { cardId }: { cardId: number } = $props()

    const session = getGameSession()
    const headline = $derived(asHeadline(cardId))
    const capability = $derived(asCapability(cardId))
    const { slot, keeperId } = $derived(session.placeOf(cardId))
    const mine = $derived(keeperId !== undefined && keeperId === session.myPlayerId)
    const price = $derived(session.priceOf(cardId) ?? 0)
    const problem = $derived(slot ? session.buyProblem(cardId) : undefined)
    const blocked = $derived(!session.canAct || problem !== undefined)

    const acts = $derived(
        mine &&
            capability !== undefined &&
            CAPABILITY_CARDS[capability].kind === CapabilityKind.Action
    )
    const unpaid = $derived(
        mine &&
            session.acting &&
            capability === Capability.KohINoor &&
            !session
                .capabilitiesOf(keeperId ?? '')
                .some((each) => each.cardId === cardId && each.awake)
    )
    const useProblem = $derived(
        capability !== undefined && (acts || unpaid)
            ? session.powerProblem({ capability })
            : undefined
    )
    const jails = $derived(
        mine && capability === Capability.Dungeon && (session.myState?.prisoners?.length ?? 0) > 0
    )
    const releaseProblem = $derived(
        jails ? session.powerProblem({ capability: Capability.Dungeon, release: true }) : undefined
    )
</script>

{#snippet cost()}{#if price > 0}for <Rupees count={price} size={18} />{:else}for free{/if}{/snippet}

{#if slot}
    {#if headline !== undefined}
        <div class="deed">
            <button
                type="button"
                class="pp-button"
                disabled={blocked}
                onclick={() => session.buy(cardId)}>Buy {@render cost()}, and it happens</button
            >
            <button
                type="button"
                class="pp-button quiet"
                disabled={blocked}
                onclick={() => session.buy(cardId, { sabotaged: true })}
                >Buy {@render cost()} to sabotage it</button
            >
            {@render gain()}
            {#if problem}<p class="why">{problem}.</p>{/if}
        </div>
    {:else}
        <div class="deed">
            <button
                type="button"
                class="pp-button"
                disabled={blocked}
                onclick={() => session.buy(cardId)}>Buy {@render cost()} and keep it</button
            >
            {@render gain()}
            {#if problem}<p class="why">{problem}.</p>{/if}
        </div>
        {#if !problem && session.augmentable.length > 0}
            <div class="deed">
                <span class="note">Or buy it to give a star, and a unit of its kind, to</span>
                {#each session.augmentable as hostId (hostId)}
                    <Choice
                        disabled={blocked}
                        onpress={() => session.buy(cardId, { augments: hostId })}
                        ><span><CardName cardId={hostId} /></span></Choice
                    >
                {/each}
            </div>
        {/if}
    {/if}
{/if}
{#if capability !== undefined && (acts || unpaid)}
    <div class="deed">
        <button
            type="button"
            class="pp-button"
            disabled={!session.canAct || useProblem !== undefined}
            onclick={() => session.startPower({ capability })}
            >{#if unpaid}Pay <Rupees count={KOH_I_NOOR_COST} size={18} /> to activate it{:else if capability === Capability.Dungeon}Imprison
                a spy{:else}Use it{/if}</button
        >
        {#if jails}
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct || releaseProblem !== undefined}
                onclick={() =>
                    session.startPower({ capability: Capability.Dungeon, release: true })}
                >Release a prisoner</button
            >
        {/if}
        {#if useProblem}<p class="why">{useProblem}.</p>{/if}
    </div>
{/if}

{#if capability !== undefined && session.takesOrders(capability)}<OrderChoice {capability} />{/if}

{#snippet gain()}
    {#if slot && slot.card.rupees > 0}
        <span class="note"
            >You collect the <Rupees count={slot.card.rupees} size={16} /> on it.</span
        >
    {/if}
{/snippet}

<style>
    .deed {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
    }
    .why {
        flex-basis: 100%;
        margin: 0;
        color: var(--pp-camel);
    }
    .note {
        color: var(--pp-dim);
    }
</style>
