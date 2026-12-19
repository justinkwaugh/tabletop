<script lang="ts">
    import { isJoker, type Contract } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName, declarationText } from '$lib/utils/contractText.js'
    import { rowAward, type ScoreSheet } from '$lib/utils/scoreSheet.js'
    import { netOf, signed, tallyText } from '$lib/utils/tally.js'

    // The cell just written, picked out. `sheet` defaults to the current score sheet.
    let {
        latest,
        sheet: given
    }: { latest?: { playerId: string; contract: Contract }; sheet?: ScoreSheet } = $props()

    const gameSession = getGameSession()
    const sheet = $derived(given ?? gameSession.scoreSheet)
    const columns = $derived(gameSession.seatsFromMe)
    const names = $derived(gameSession.cardNames)
    const points = $derived(
        Object.fromEntries(
            columns.map((playerId) => [
                playerId,
                sheet.rows.reduce((sum, row) => sum + (row.cells[playerId]?.written ?? 0), 0)
            ])
        )
    )

    // A Joker's cell names how it was played, once that hand's history is loaded.
    function jokerTitle(written: boolean, playerId: string, contract: Contract) {
        const play = written && isJoker(contract) ? gameSession.jokerPlay(playerId, contract) : undefined
        return play ? declarationText(play, names) : undefined
    }
</script>

<table class="score-sheet">
    <thead>
        <tr>
            <th>Contract</th>
            {#each columns as playerId (playerId)}
                <th class="score" style:--seat={gameSession.colors.getPlayerBgColorValue(playerId)}>
                    <span class="name">{gameSession.getPlayerName(playerId)}</span>
                </th>
            {/each}
        </tr>
    </thead>
    <tbody>
        {#each sheet.rows as row (row.contract)}
            <tr>
                <th scope="row">
                    {contractName(row.contract, names)} <small>×{row.value}</small>
                    {#if row.tied}
                        <span class="tied" title="Tied: this row pays after the last deal"
                            >tie</span
                        >
                    {/if}
                </th>
                {#each columns as playerId (playerId)}
                    {@const cell = row.cells[playerId]}
                    {@const award = row.settlement ? rowAward(row.settlement, playerId) : 0}
                    <td
                        class="score"
                        class:latest={latest?.playerId === playerId &&
                            latest.contract === row.contract}
                        title={jokerTitle(cell !== undefined, playerId, row.contract)}
                    >
                        <span class="cell">
                            {#if award !== 0}
                                <span class="award" class:gain={award > 0} class:loss={award < 0}
                                    >{signed(award)}</span
                                >
                            {/if}
                            <span class="written">{cell?.written ?? ''}</span>
                        </span>
                    </td>
                {/each}
            </tr>
        {/each}
        <tr class="match">
            <th scope="row" title="Sticks and potatoes from every trick or no trick">Match</th>
            {#each columns as playerId (playerId)}
                {@const match = sheet.match[playerId] ?? { sticks: 0, potatoes: 0 }}
                {@const net = netOf(match)}
                <td class="score" class:gain={net > 0} class:loss={net < 0}>
                    {match.sticks + match.potatoes > 0 ? signed(net) : ''}
                </td>
            {/each}
        </tr>
    </tbody>
    <tfoot>
        <tr>
            <th scope="row">Points</th>
            {#each columns as playerId (playerId)}
                <td class="score">{points[playerId]}</td>
            {/each}
        </tr>
        <tr class="total">
            <th scope="row">Score</th>
            {#each columns as playerId (playerId)}
                {@const total = sheet.totals[playerId] ?? { sticks: 0, potatoes: 0 }}
                <td class="score" title={tallyText(total)}>{signed(netOf(total))}</td>
            {/each}
        </tr>
    </tfoot>
</table>

<style>
    /* Separate borders: a collapsed table lets rows show through its sticky header. */
    .score-sheet {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 0.9em;
    }

    th,
    td {
        padding: 2px 6px;
        text-align: left;
        white-space: nowrap;
    }

    thead th {
        position: sticky;
        top: 0;
        background: var(--sheet-bg, rgb(16 28 20));
        font-weight: 600;
    }

    th.score {
        border-bottom: 3px solid var(--seat);
    }

    .name {
        display: inline-block;
        max-width: 7em;
        overflow: hidden;
        text-overflow: ellipsis;
        vertical-align: bottom;
    }

    tbody th {
        font-weight: 600;
    }

    small {
        font-weight: 400;
        opacity: 0.6;
    }

    .score {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    /* The award sits to the left of the number, so the numbers stay in a column. */
    .cell {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
    }

    .written {
        min-width: 2.2em;
    }

    .award {
        font-size: 0.8em;
        font-weight: 700;
    }

    .tied {
        margin-left: 4px;
        padding: 0 4px;
        border-radius: 4px;
        border: 1px solid currentColor;
        font-size: 0.7em;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.75;
    }

    .gain {
        color: var(--gain, #8fdcaa);
    }

    .loss {
        color: var(--loss, #f0a093);
    }

    .latest {
        background: rgb(242 201 76 / 0.22);
        font-weight: 700;
    }

    .match th,
    .match td {
        border-top: 1px dashed rgb(128 128 128 / 0.5);
    }

    tfoot th,
    tfoot td {
        border-top: 1px solid rgb(128 128 128 / 0.6);
        font-weight: 700;
    }
</style>
