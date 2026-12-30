<script lang="ts">
    import {
        HandSize,
        Outcome,
        PinnarPerBet,
        playedDefinition,
        type HandResult
    } from '@tabletop/vira'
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
    import TermLines from './TermLines.svelte'

    // One hand's result, from its end action alone: the contract and how it went, what it paid,
    // the stock left unseen, and after the last deal the pool shared out. Told in the labelled
    // lines a contract's terms use: one heading, gold labels and plain text, all one size.
    let { result, onclose }: { result: HandResult; onclose: () => void } = $props()

    const gameSession = getGameSession()
    const record = $derived(result.record)
    const definition = $derived(playedDefinition(record.bid.contract, record.gaskMisar))
    const thieves = $derived(thiefPassText(record, gameSession.names))
    const declarer = $derived(gameSession.getPlayerName(record.declarerId))
    const handCards = $derived(definition.kind === 'misar' ? definition.cards : HandSize)
    const ending = $derived(
        record.surrendered
            ? 'surrendered'
            : record.settlement.outcome === Outcome.Won
              ? 'won'
              : 'lost'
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
    const sentences = (...parts: (string | undefined)[]) =>
        parts
            .flatMap((part) => (part ? [`${part.charAt(0).toUpperCase()}${part.slice(1)}.`] : []))
            .join(' ')

    const lines = $derived([
        {
            label: 'Contract',
            text: sentences(
                `${playedText(record.bid, record.trump, record.gaskMisar)}${record.secondExchange ? ', after omköp' : ''}`
            )
        },
        {
            label: 'Result',
            text: record.surrendered
                ? sentences('surrendered before play')
                : sentences(
                      `${outcomeText(record.bid.contract, record.settlement.outcome, record.gaskMisar)}, with ${tricks}`,
                      stoppedEarly
                          ? `play stopped after trick ${record.tricksPlayed}, as no later trick could change the payment`
                          : undefined
                  )
        },
        {
            label: 'Payment',
            text: sentences(
                `${declarer} ${settlementText(record.settlement)}`,
                record.antes > 0 ? antesText(record.antes) : undefined
            )
        },
        ...(thieves ? [{ label: 'Passing', text: sentences(thieves) }] : []),
        {
            label: 'Pool',
            text: result.poolShares
                ? sentences(
                      `shared out after the last deal: ${pinnarText(result.poolShares.reduce((sum, share) => sum + share.pinnar, 0))}, a third each, any odd pinnar by the Sydgöken rule`
                  )
                : sentences(
                      `holds ${betarText(record.pool)}, worth ${pinnarText(record.pool * PinnarPerBet)}`
                  )
        }
    ])

    function changeOf(playerId: string): number {
        return record.changes.find((change) => change.playerId === playerId)?.pinnar ?? 0
    }

    function shareOf(playerId: string): number | undefined {
        return result.poolShares?.find((share) => share.playerId === playerId)?.pinnar
    }
</script>

<section class="summary" aria-label="Hand {record.deal}">
    <header>
        <h2>Hand {record.deal}: {declarer} {ending}</h2>
        <button type="button" class="close" aria-label="Close" title="Close" onclick={onclose}
            >×</button
        >
    </header>
    <TermLines {lines} />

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
                <th scope="row">Pinnar</th>
                {#each columns as playerId (playerId)}
                    <td>{signed(changeOf(playerId))}</td>
                {/each}
            </tr>
            {#if result.poolShares}
                <tr>
                    <th scope="row">Pool share</th>
                    {#each columns as playerId (playerId)}
                        <td>{signed(shareOf(playerId) ?? 0)}</td>
                    {/each}
                </tr>
            {/if}
        </tbody>
    </table>

    {#if result.unusedStock.length > 0}
        <div class="stock">
            <span class="label" title="Left in the stock, unseen during play">Stock left</span>
            <div class="cards">
                {#each result.unusedStock as cardId (cardId)}
                    <Card {cardId} />
                {/each}
            </div>
        </div>
    {/if}
</section>

<style>
    /* As the bid menu looks: navy, cream type, gold headings. Sized in its own type, which the
       board sets. */
    .summary {
        --label-width: 5.6em;
        --line-gap: 0.35em;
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
        line-height: 1.35;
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

    table {
        width: 100%;
        margin: var(--summary-table-gap, 0.8em) 0;
        border-collapse: collapse;
        table-layout: fixed;
        font-variant-numeric: tabular-nums;
    }

    th,
    td {
        padding: 0.25em 0;
        font-weight: 400;
        text-align: center;
    }

    thead th {
        overflow-wrap: anywhere;
        border-bottom: 3px solid var(--seat);
    }

    th:first-child {
        width: calc(var(--label-width) + 10px);
        border-bottom: 0;
        text-align: left;
    }

    tbody th,
    .label {
        color: #e8c35a;
    }

    .stock {
        display: grid;
        grid-template-columns: var(--label-width) minmax(0, 1fr);
        gap: 10px;
    }

    /* A whole stock of 13 fits one row; on phones the cards overlap to stay readable. */
    .cards {
        --card-w: var(--summary-card, 44px);
        display: flex;
    }

    .cards > :global(*) {
        flex: none;
    }

    .cards > :global(* + *) {
        margin-left: var(--summary-card-gap, 4px);
    }
</style>
