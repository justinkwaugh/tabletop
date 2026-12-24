<script lang="ts">
    import {
        ASSASSINATION_COST,
        EMPIRE_ADJECTIVES,
        Impact,
        REGION_NAMES,
        Side,
        SpecialAction,
        bribeCost,
        cardDefinition,
        cardName,
        hasImpact,
        wouldCoup
    } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import LoyaltyWarning from '../cards/LoyaltyWarning.svelte'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import ToolTitle from './ToolTitle.svelte'

    // A bribe and an assassination are both aimed at a card one of the player's spies is on.
    const session = getGameSession()
    const bribes = $derived(session.special?.action === SpecialAction.Bribe)
    const targetId = $derived(session.aimedCardId)
    const target = $derived(targetId === undefined ? undefined : cardDefinition(targetId))
    const rank = $derived(targetId === undefined ? 0 : session.gameState.rankOf(targetId))
    const owner = $derived(targetId === undefined ? undefined : session.gameState.ownerOf(targetId))
    const ownerName = $derived(
        owner?.playerId === session.myPlayerId ? 'your own' : `${session.nameOf(owner?.playerId)}’s`
    )
    const turns = $derived(
        target?.patriot && bribes && target.patriot !== session.myState?.loyalty
            ? target.patriot
            : undefined
    )
    const coup = $derived(
        bribes &&
            targetId !== undefined &&
            owner !== undefined &&
            target !== undefined &&
            wouldCoup(session.gameState, targetId) &&
            session.gameState.tribes(target.region, owner.playerId) > 0
    )
    const ready = $derived(
        session.canAct &&
            (session.payees.length === 0 || session.payeeId !== undefined) &&
            (session.refuges.length === 0 || session.refugeId !== undefined)
    )
    const lone = $derived((session.myState?.tableau.length ?? 0) === 0)
</script>

<Panel>
    {#snippet prompt()}<ToolTitle />{/snippet}
    {#snippet detail()}
        {#if targetId !== undefined && target}
            {#if bribes}
                Take {cardName(targetId)} from {session.nameOf(owner?.playerId)} for {bribeCost(
                    session.gameState,
                    targetId
                )}
                rupees.{#if turns}
                    {' '}<LoyaltyWarning empire={turns} />{/if}{#if coup}
                    {' '}It is a coup: their tribes in {REGION_NAMES[target.region]} become yours.{/if}
            {:else}
                Discard {ownerName}
                {cardName(targetId)} for {ASSASSINATION_COST} rupees{#if target.prize}, or keep the
                    card as a Loyalty Prize worth one {EMPIRE_ADJECTIVES[target.prize]} influence{/if}.{#if hasImpact(targetId, Impact.Leveraged)}
                    {' '}It is Leveraged, so its owner pays back {rank}{' '}{rank === 1
                        ? 'rupee'
                        : 'rupees'}.{/if}{#if target.prize && target.prize !== session.myState?.loyalty}
                    {' '}With the prize: <LoyaltyWarning empire={target.prize} />{/if}
            {/if}
        {:else}
            {bribes
                ? 'Choose a card with your spy on it to take. It costs two rupees for each of its stars.'
                : `Choose a card with your spy on it to assassinate, for ${ASSASSINATION_COST} rupees.`}
        {/if}
    {/snippet}
    {#if targetId !== undefined && target}
        {#if session.refuges.length > 0}
            <ChoiceRow label="Your spy goes to">
                {#each session.refuges as cardId (cardId)}
                    <Choice
                        chosen={session.refugeId === cardId}
                        disabled={!session.canAct}
                        onpress={() => session.press({ kind: PressKind.Refuge, cardId })}
                        ><span
                            ><CardName {cardId} />{#if cardId === targetId}, and home with it{/if}</span
                        ></Choice
                    >
                {/each}
            </ChoiceRow>
        {/if}
        {#if session.payees.length > 0}
            <PayeeChoice
                cardIds={session.payees}
                chosenId={session.payeeId ?? null}
                onpress={(cardId) => session.press({ kind: PressKind.Payee, cardId })}
            />
        {/if}
        <div class="buttons">
            {#if bribes}
                {#each lone ? [Side.Right] : [Side.Left, Side.Right] as side (side)}
                    <button
                        type="button"
                        class="pp-button"
                        disabled={!ready}
                        onclick={() => session.sendBribe(side)}
                        >{lone
                            ? `Bribe ${cardName(targetId)}`
                            : `Bribe to the ${side} of your tableau`}</button
                    >
                {/each}
            {:else}
                <button
                    type="button"
                    class="pp-button"
                    disabled={!ready}
                    onclick={() => session.sendAssassination(false)}>Assassinate and discard</button
                >
                {#if target.prize}
                    <button
                        type="button"
                        class="pp-button"
                        disabled={!ready}
                        onclick={() => session.sendAssassination(true)}
                        >Keep as {EMPIRE_ADJECTIVES[target.prize]} Prize</button
                    >
                {/if}
            {/if}
        </div>
    {/if}
</Panel>

<style>
    .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
    }
</style>
