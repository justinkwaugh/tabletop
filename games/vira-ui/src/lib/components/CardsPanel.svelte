<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { CardChoice } from '$lib/model/session.svelte.js'
    import { pinnarText } from '$lib/utils/contractText.js'
    import OmkopRates from './OmkopRates.svelte'

    // Choosing cards from the hand to discard: in an exchange, drawing as many from the stock; in
    // omköp, after paying the opponents; or down to the hand the contract is played with. In gask
    // the declarer instead chooses the cards to keep before taking the stock.
    let { choice }: { choice: CardChoice } = $props()

    const gameSession = getGameSession()
    const chosen = $derived(gameSession.chosenCards.length)
    const ready = $derived(chosen >= choice.min && chosen <= choice.max)
    const cardsWord = (count: number) => (count === 1 ? '1 card' : `${count} cards`)
    const state = $derived(gameSession.gameState)
    // Vira, gök and a gask keep 13 from the stock and the hand; a misär is played with 13, 12 or 11.
    const keeps = $derived(
        choice.kind === 'discard'
            ? state.player(gameSession.myPlayerId()).handCount - choice.max
            : 13
    )
    const misar = $derived(state.definition().kind === 'misar')
    // How many to exchange: any number, at least some, or exactly the bid's number.
    const howMany = $derived(
        choice.min === choice.max
            ? cardsWord(choice.max)
            : choice.min > 0
              ? `at least ${cardsWord(choice.min)}, up to ${choice.max},`
              : `up to ${cardsWord(choice.max)}`
    )
</script>

<div class="panel">
    <p>
        {#if choice.kind === 'keep'}
            Choose {cardsWord(choice.max)} to keep: the rest of your hand is discarded, and you take the
            whole stock{chosen > 0 ? `: ${chosen} chosen` : ''}.
        {:else if choice.kind === 'discard'}
            Choose {cardsWord(choice.max)} to discard{misar
                ? `, and play the misär with ${keeps}`
                : ', keeping 13 from the stock and your hand'}: {chosen} chosen.
        {:else if choice.kind === 'omkop'}
            Or exchange again (omköp): click {choice.min === choice.max
                ? cardsWord(choice.min)
                : 'at least one card'} in your hand to discard, and draw as many. {(gameSession.omkopCost ??
                0) > 0
                ? `You first pay ${pinnarText(gameSession.omkopCost ?? 0)} to each opponent.`
                : 'There are no pinnar to pay.'}
        {:else}
            Choose {howMany} to discard, and draw as many from the stock{chosen > 0
                ? `: ${chosen} chosen`
                : ''}. New cards can’t be taken back.
        {/if}
    </p>
    <div class="offer">
        {#if choice.kind === 'omkop'}<OmkopRates definition={state.definition()} />{/if}
        <div class="buttons">
            {#if choice.kind === 'keep'}
                <button
                    type="button"
                    class="choice strong"
                    disabled={!ready}
                    onclick={() => gameSession.discardChosen()}
                    >{ready
                        ? `Keep ${cardsWord(choice.max)}, take the stock`
                        : `Keep: ${chosen} of ${choice.max} chosen`}</button
                >
            {:else if choice.kind === 'discard'}
                <button
                    type="button"
                    class="choice strong"
                    disabled={!ready}
                    onclick={() => gameSession.discardChosen()}
                    >Discard {cardsWord(choice.max)}</button
                >
            {:else if choice.kind === 'omkop'}
                <button
                    type="button"
                    class="choice"
                    disabled={!ready}
                    onclick={() => gameSession.exchangeChosen()}
                    >{ready
                        ? `Exchange again: ${cardsWord(chosen)}`
                        : choice.min === choice.max
                          ? `Exchange again: ${chosen} of ${choice.max} chosen`
                          : 'Exchange again: choose cards'}</button
                >
            {:else}
                <button
                    type="button"
                    class="choice strong"
                    disabled={!ready}
                    onclick={() => gameSession.exchangeChosen()}
                    >{ready
                        ? chosen === 0
                            ? 'Keep my hand'
                            : `Exchange ${cardsWord(chosen)}`
                        : choice.min === choice.max
                          ? `Exchange: ${chosen} of ${choice.max} chosen`
                          : `Exchange: choose at least ${cardsWord(choice.min)}`}</button
                >
            {/if}
        </div>
    </div>
</div>
