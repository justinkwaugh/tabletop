<script lang="ts">
    import { asHeadline, isTopple } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Sheet from '../Sheet.svelte'

    // Ending the turn, after what leaves the market with it. It is asked twice only where the game
    // would end too.
    let { quiet }: { quiet: boolean } = $props()

    const session = getGameSession()
    let asking = $state(false)

    const ending = $derived(
        session.rules.nationBuilding
            ? 'The most victory points win.'
            : 'The most military stars win, then the most rupees.'
    )

    const discarded = $derived(session.lapsing.filter((cardId) => asHeadline(cardId) === undefined))
    const coming = $derived(session.lapsing.filter((cardId) => asHeadline(cardId) !== undefined))

    function press() {
        if (session.endingEndsGame) asking = true
        else session.endTurn()
    }
    function confirm() {
        asking = false
        session.endTurn()
    }
</script>

<div class="end">
    {#if session.lapsing.length > 0}
        <p>
            Ending your turn
            {#if discarded.length > 0}discards
                {#each discarded as cardId, index (cardId)}{index > 0 ? ' and ' : ''}{isTopple(
                        cardId
                    )
                        ? 'a '
                        : ''}<CardName {cardId} live />{/each}
                from the Free column{/if}{#if coming.length > 0}{discarded.length > 0
                    ? ', and '
                    : ' '}brings
                {#each coming as cardId, index (cardId)}{index > 0 ? ' and ' : ''}<CardName
                        {cardId}
                        live
                    />{/each} to pass{/if}.
            {#if session.endingEndsGame}<b class="last"
                    >That is the last Topple, so the game ends.</b
                >{/if}
        </p>
    {/if}
    <button type="button" class="pp-button" class:quiet disabled={!session.canAct} onclick={press}
        >End turn</button
    >
</div>

{#snippet answers()}
    <div class="answers">
        <button type="button" class="pp-button" disabled={!session.canAct} onclick={confirm}
            >End the game</button
        >
        <button type="button" class="pp-button quiet" onclick={() => (asking = false)}
            >Keep playing</button
        >
    </div>
{/snippet}

{#if asking}
    <Sheet
        title="End the game?"
        width={420}
        testid="pp-end-game"
        onclose={() => (asking = false)}
        foot={answers}
    >
        <p class="question">
            The last Topple is still in the Free column. If your turn ends now it is discarded, and
            the game ends with it. {ending}
        </p>
    </Sheet>
{/if}

<style>
    .end {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }
    p {
        margin: 0;
        font-size: 15px;
        line-height: 1.4;
        text-wrap: balance;
    }
    .last {
        color: var(--pp-camel);
    }
    .question {
        font-size: 16px;
    }
    .answers {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
</style>
