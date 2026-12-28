<script lang="ts">
    import { HandSize, Outcome, playedDefinition, type HandResult } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { antesText, thiefPassText } from '$lib/utils/actionDescription.js'
    import {
        betarText,
        outcomeText,
        pinnarText,
        playedText,
        settlementText,
        signed,
        tricksText
    } from '$lib/utils/contractText.js'
    import Card from './Card.svelte'

    // One hand's result, from its end action alone: the contract and how it went, what it paid,
    // the stock left unseen, and after the last deal the pool shared out.
    let { result, onclose }: { result: HandResult; onclose: () => void } = $props()

    const gameSession = getGameSession()
    const record = $derived(result.record)
    const definition = $derived(playedDefinition(record.bid.contract, record.gaskMisar))
    const thieves = $derived(thiefPassText(record, gameSession.names))
    const declarer = $derived(gameSession.getPlayerName(record.declarerId))
    const handCards = $derived(definition.kind === 'misar' ? definition.cards : HandSize)
    const outcome = $derived(
        record.surrendered
            ? 'Surrendered'
            : `${outcomeText(record.bid.contract, record.settlement.outcome, record.gaskMisar)}`
    )
    const tricks = $derived(
        definition.kind === 'suit'
            ? `${tricksText(record.declarerTricks)} of ${definition.tricks}`
            : record.declarerTricks === 0
              ? 'no trick'
              : tricksText(record.declarerTricks)
    )
    const stoppedEarly = $derived(!record.surrendered && record.tricksPlayed < handCards)
    const columns = $derived(gameSession.seatsFromMe)

    function changeOf(playerId: string): number {
        return record.changes.find((change) => change.playerId === playerId)?.pinnar ?? 0
    }

    function shareOf(playerId: string): number | undefined {
        return result.poolShares?.find((share) => share.playerId === playerId)?.pinnar
    }
</script>

<section class="summary" aria-label="Hand {record.deal}">
    <header>
        <h2>Hand {record.deal}</h2>
        <button type="button" class="close" aria-label="Close" title="Close" onclick={onclose}
            >×</button
        >
    </header>
    <p class="contract">
        {declarer} played {playedText(
            record.bid,
            record.trump,
            record.gaskMisar
        )}{record.secondExchange ? ', after omköp' : ''}.
    </p>
    <p class="outcome" class:won={record.settlement.outcome === Outcome.Won && !record.surrendered}>
        {outcome}{record.surrendered ? '' : `, with ${tricks}`}.
    </p>
    {#if stoppedEarly}
        <p class="note">
            Play stopped after trick {record.tricksPlayed}: no later trick could change the payment.
        </p>
    {/if}
    <p>{declarer} {settlementText(record.settlement)}.</p>
    {#if record.antes > 0}
        <p class="note">{antesText(record.antes)}.</p>
    {/if}
    {#if thieves}
        <p>{thieves}.</p>
    {/if}

    <table>
        <thead>
            <tr>
                <th></th>
                {#each columns as playerId (playerId)}
                    <th
                        scope="col"
                        style:--seat={gameSession.colors.getPlayerBgColorValue(playerId)}
                        >{gameSession.getPlayerName(playerId)}</th
                    >
                {/each}
            </tr>
        </thead>
        <tbody>
            <tr>
                <th scope="row">This hand</th>
                {#each columns as playerId (playerId)}
                    <td class:gain={changeOf(playerId) > 0} class:loss={changeOf(playerId) < 0}
                        >{signed(changeOf(playerId))}</td
                    >
                {/each}
            </tr>
            {#if result.poolShares}
                <tr>
                    <th scope="row">Pool shared</th>
                    {#each columns as playerId (playerId)}
                        <td>{signed(shareOf(playerId) ?? 0)}</td>
                    {/each}
                </tr>
            {/if}
        </tbody>
    </table>
    <p class="note">
        In pinnar (8 to a bet). The pool {result.poolShares
            ? 'was shared out after the last deal'
            : `holds ${betarText(record.pool)}`}.
    </p>

    {#if result.unusedStock.length > 0}
        <div class="stock">
            <p class="label">Left in the stock, unseen during play</p>
            <div class="cards">
                {#each result.unusedStock as cardId (cardId)}
                    <Card {cardId} />
                {/each}
            </div>
        </div>
    {/if}
    {#if result.poolShares}
        <p class="note">
            Each player took a third of the pool, {pinnarText(
                result.poolShares.reduce((sum, share) => sum + share.pinnar, 0)
            )} in all; any odd pinnar went by the Sydgöken rule.
        </p>
    {/if}
</section>

<style>
    /* As the bid menu looks: navy, cream type, gold headings. Sized in its own type, which the
       board sets. */
    .summary {
        width: var(--summary-width, 800px);
        flex: 0 1 auto;
        min-height: 0;
        margin-block: auto;
        overflow-y: auto;
        padding: 0 1.4em 1.1em;
        border: 1px solid rgb(232 195 90 / 0.45);
        border-radius: 14px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        font-size: var(--summary-type, 1.2rem);
        pointer-events: auto;
    }

    /* The title and the × stay as a long summary scrolls under them. */
    header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: 0 -1.4em 0.5em;
        padding: 0.45em 1.4em 0.35em;
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
        background: rgb(13 30 45);
    }

    h2 {
        color: #e8c35a;
        font-size: 1.2em;
        font-weight: 600;
    }

    .close {
        width: 1.7em;
        height: 1.7em;
        border-radius: 50%;
        font-size: 1.2em;
        line-height: 1;
        opacity: 0.8;
    }

    .close:hover {
        background: rgb(232 195 90 / 0.2);
    }

    p {
        margin: 0.25em 0;
    }

    .contract {
        font-weight: 600;
    }

    .outcome {
        font-size: 1.25em;
        font-weight: 700;
        color: #f0a193;
    }

    .outcome::first-letter {
        text-transform: uppercase;
    }

    .outcome.won {
        color: #8fd6a8;
    }

    .note {
        font-size: 0.85em;
        color: rgb(241 231 207 / 0.7);
    }

    table {
        width: 100%;
        margin: 0.7em 0 0.4em;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
    }

    th,
    td {
        padding: 0.25em 0.5em;
        border-bottom: 1px solid rgb(241 231 207 / 0.12);
        text-align: right;
    }

    thead th {
        border-bottom: 3px solid var(--seat);
    }

    thead th:first-child {
        border-bottom-color: rgb(241 231 207 / 0.12);
    }

    tbody th {
        text-align: left;
        font-weight: 600;
    }

    .gain {
        color: #8fd6a8;
        font-weight: 700;
    }

    .loss {
        color: #f0a193;
        font-weight: 700;
    }

    .stock {
        margin-top: 0.7em;
    }

    .label {
        font-size: 0.7em;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: rgb(241 231 207 / 0.55);
    }

    .cards {
        --card-w: 50px;
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
    }
</style>
