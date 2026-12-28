<script lang="ts">
    import {
        Outcome,
        PinnarPerBet,
        suitOf,
        type HandRecord,
        type PinnarChange
    } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { suitName, suitSign } from '$lib/utils/cardFaces.js'
    import {
        balanceText,
        betarText,
        contractName,
        pinnarText,
        playedText,
        signed
    } from '$lib/utils/contractText.js'
    import { handRecords, poolChange, trumpStanding } from '$lib/utils/scoreSheet.js'

    // Each hand on its line: who played what, how it went, and what it did to each player and to
    // the pool, all in pinnar, so every line and the total add up to zero. The pool is paid in
    // betar, so the last line gives those too.
    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const columns = $derived(gameSession.seatsFromMe)
    const records = $derived(handRecords(gameSession.actions))
    const shares = $derived(gameSession.lastHandResult?.poolShares)

    const ResultNames: Readonly<Record<Outcome, string>> = {
        [Outcome.Won]: 'Won',
        [Outcome.Simple]: 'Lost',
        [Outcome.Codille]: 'Codille'
    }

    function resultOf(record: HandRecord): string {
        return record.surrendered ? 'Surr.' : ResultNames[record.settlement.outcome]
    }

    // The bid in full and the hand's Preference, which its line has no room for.
    function detailsOf({ bid, trump, gaskMisar, preferenceCard }: HandRecord): string {
        return `${playedText(bid, trump, gaskMisar)}. Preference was ${suitName(suitOf(preferenceCard))}`
    }

    function changeOf(changes: readonly PinnarChange[], playerId: string): number {
        return changes.find((change) => change.playerId === playerId)?.pinnar ?? 0
    }
</script>

<table>
    <thead>
        <tr>
            <th scope="col">#</th>
            <th scope="col" class="contract">Contract</th>
            {#each columns as playerId (playerId)}
                <th
                    scope="col"
                    class="player"
                    style:--seat={gameSession.colors.getPlayerBgColorValue(playerId)}
                    title={gameSession.getPlayerName(playerId)}
                    >{gameSession.getPlayerName(playerId).slice(0, 3)}</th
                >
            {/each}
            <th scope="col" title="What the pool took in or paid out, in pinnar">Pool</th>
        </tr>
    </thead>
    <tbody>
        {#if !gameSession.hasCompleteHistory}
            <tr><td colspan={columns.length + 3} class="empty">Reading earlier hands…</td></tr>
        {/if}
        {#each records as record (record.deal)}
            {@const standing = trumpStanding(record)}
            <tr>
                <td class="deal">{record.deal}</td>
                <td class="contract" title={detailsOf(record)}>
                    <span
                        class="dot"
                        style:background={gameSession.colors.getPlayerBgColorValue(
                            record.declarerId
                        )}
                        title={gameSession.getPlayerName(record.declarerId)}
                    ></span>
                    {contractName(record.bid.contract)}{record.gaskMisar
                        ? ' misär'
                        : record.trump
                          ? ` ${suitSign(record.trump)}`
                          : ''}
                    <span class="how"
                        >{standing ? `${standing} · ` : ''}<span
                            class="result"
                            class:won={!record.surrendered &&
                                record.settlement.outcome === Outcome.Won}
                            >{resultOf(record)}{record.secondExchange ? ' (omköp)' : ''}</span
                        ></span
                    >
                </td>
                {#each columns as playerId (playerId)}
                    {@const change = changeOf(record.changes, playerId)}
                    <td class:gain={change > 0} class:loss={change < 0}>{signed(change)}</td>
                {/each}
                <td>{signed(poolChange(record))}</td>
            </tr>
        {:else}
            {#if gameSession.hasCompleteHistory}
                <tr><td colspan={columns.length + 3} class="empty">No hand played yet.</td></tr>
            {/if}
        {/each}
        {#if shares}
            <tr>
                <td></td>
                <td class="contract">Pool shared out</td>
                {#each columns as playerId (playerId)}
                    {@const share = changeOf(shares, playerId)}
                    <td class:gain={share > 0}>{signed(share)}</td>
                {/each}
                <td>{signed(poolChange({ changes: shares }))}</td>
            </tr>
        {/if}
    </tbody>
    <tfoot>
        <tr>
            <th scope="row" colspan="2">Total</th>
            {#each columns as playerId (playerId)}
                <td>{balanceText(state.getPlayerState(playerId).balance)}</td>
            {/each}
            <td>{balanceText(state.pool * PinnarPerBet)}</td>
        </tr>
        <tr class="note">
            <td colspan={columns.length + 3}
                >{state.pool > 0
                    ? `In the pool: ${betarText(state.pool)} × ${PinnarPerBet} pinnar = ${pinnarText(state.pool * PinnarPerBet)}`
                    : `All in pinnar: 1 bet in the pool is ${PinnarPerBet} pinnar`}</td
            >
        </tr>
    </tfoot>
</table>

<style>
    table {
        width: 100%;
        border-collapse: collapse;
    }

    th,
    td {
        padding: 2px 4px;
        border-bottom: 1px solid #d8c69d;
        text-align: right;
        vertical-align: top;
    }

    thead th {
        font-size: 0.83rem;
        font-weight: 700;
    }

    .player {
        border-bottom: 3px solid var(--seat);
    }

    .deal {
        color: #8a7346;
    }

    .contract {
        text-align: left;
    }

    .dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
    }

    .how {
        display: block;
        font-size: 0.83rem;
    }

    .result {
        color: #9b2c2c;
    }

    .result.won {
        color: #2c6e49;
    }

    .gain {
        color: #2c6e49;
    }

    .loss {
        color: #9b2c2c;
    }

    .empty {
        text-align: center;
        opacity: 0.6;
    }

    tfoot th,
    tfoot td {
        border-top: 2px solid #8a7346;
        border-bottom: none;
        font-weight: 700;
    }

    tfoot th {
        text-align: left;
    }

    .note td {
        border-top: none;
        font-size: 0.83rem;
        font-weight: 400;
    }
</style>
