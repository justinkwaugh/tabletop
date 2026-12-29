<script lang="ts">
    import { ActionType, definitionOf, Exposure } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        pinnarText,
        playedInSentence,
        playedText,
        settlementText
    } from '$lib/utils/contractText.js'
    import CardsPanel from './CardsPanel.svelte'
    import SurrenderButton from './SurrenderButton.svelte'

    // Just before the opponents may buy, or before play when they cannot, the declarer plays or
    // surrenders; after a first exchange they may instead exchange again.
    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const bid = $derived(state.bid)
    const played = $derived(bid ? playedText(bid, state.trump, state.gaskMisar) : 'your contract')
    const playing = $derived(
        bid ? playedInSentence(bid, state.trump, state.gaskMisar) : 'your contract'
    )
    const cost = $derived(gameSession.surrenderCost)
    const choice = $derived(gameSession.cardChoice)
    const open = $derived(state.shownHandId === gameSession.myPlayer?.id)
    const royale = $derived(state.exposure() === Exposure.Royale)
    const mayTurnAgain = $derived(gameSession.canTake(ActionType.TurnAgain))
    const turned = $derived.by(() => {
        const definition = bid ? definitionOf(bid.contract) : undefined
        return definition?.kind === 'suit' ? (definition.turned ?? 0) : 0
    })
    const cardsWord = (count: number) => (count === 1 ? '1 card' : `${count} cards`)
</script>

<div class="panel">
    <p>
        Choose whether to play {playing} or surrender.{open && royale
            ? ' Your hand lies face up.'
            : ''}
        {#if cost}<span class="note">Surrendering {settlementText(cost)}.</span>{/if}
    </p>
    <div class="buttons">
        <button type="button" class="choice strong" onclick={() => gameSession.stand()}>Play</button
        >
        <SurrenderButton contract={played} {cost} />
    </div>
    {#if choice}
        <CardsPanel {choice} />
    {/if}
    {#if mayTurnAgain}
        <p>
            Or choose to turn again{(gameSession.omkopCost ?? 0) > 0
                ? `: pay ${pinnarText(gameSession.omkopCost ?? 0)} to each opponent,`
                : ', with no pinnar to pay:'} turn {cardsWord(turned)} from the stock for new trumps,
            and exchange at least {cardsWord(turned)} again.
        </p>
        <div class="buttons">
            <button type="button" class="choice" onclick={() => gameSession.turnAgain()}
                >Turn again</button
            >
        </div>
    {/if}
</div>
