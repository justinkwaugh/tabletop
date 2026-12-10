<script lang="ts">
    import { isJoker, type Contract } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName, declarationText } from '$lib/utils/contractText.js'
    import { rowAward, rowTallyOf } from '$lib/utils/scoreSheet.js'
    import { netOf, signed, tallyText } from '$lib/utils/tally.js'
    import Tally from './Tally.svelte'

    // The cell just written, picked out.
    let { latest }: { latest?: { playerId: string; contract: Contract } } = $props()

    const gameSession = getGameSession()
    const sheet = $derived(gameSession.scoreSheet)
    const columns = $derived(gameSession.seatsFromMe)
    const names = $derived(gameSession.cardNames)
    const marks = $derived(gameSession.scoreStyle === 'tally')
    const points = $derived(
        Object.fromEntries(
            columns.map((playerId) => [
                playerId,
                sheet.rows.reduce((sum, row) => sum + (row.cells[playerId]?.written ?? 0), 0)
            ])
        )
    )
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
                        title={cell && isJoker(row.contract)
                            ? declarationText(cell.declaration, names)
                            : undefined}
                    >
                        <span class="cell">
                            {#if award !== 0 && row.settlement}
                                {#if marks}
                                    <span class="award"
                                        ><Tally
                                            tally={rowTallyOf(row.settlement, playerId)}
                                            size={13}
                                        /></span
                                    >
                                {:else}
                                    <span class="award" class:gain={award > 0} class:loss={award < 0}
                                        >{signed(award)}</span
                                    >
                                {/if}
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
                <td class="score" class:gain={!marks && net > 0} class:loss={!marks && net < 0}>
                    {#if match.sticks + match.potatoes > 0}
                        {#if marks}<Tally tally={match} size={13} />{:else}{signed(net)}{/if}
                    {/if}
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
                <td class="score" title={tallyText(total)}>
                    {#if marks}<Tally tally={total} size={15} />{:else}{signed(netOf(total))}{/if}
                </td>
            {/each}
        </tr>
    </tfoot>
</table>

<style>
    /* Separate borders: a collapsed table lets rows show through its sticky header. */
    .score-sheet {
        --stick: var(--gain, #8fdcaa);
        --potato: var(--loss, #f0a093);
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
