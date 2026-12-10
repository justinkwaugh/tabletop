<script lang="ts">
    import { isJoker, type Contract } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName, declarationText } from '$lib/utils/contractText.js'
    import { rowAward } from '$lib/utils/scoreSheet.js'

    // The cell just written, picked out.
    let { latest }: { latest?: { playerId: string; contract: Contract } } = $props()

    const gameSession = getGameSession()
    const sheet = $derived(gameSession.scoreSheet)
    const columns = $derived(gameSession.seatsFromMe)
    const names = $derived(gameSession.cardNames)
    const settled = $derived(sheet.rows.some((row) => row.settlement !== undefined))
    const points = $derived(
        Object.fromEntries(
            columns.map((playerId) => [
                playerId,
                sheet.rows.reduce((sum, row) => sum + (row.cells[playerId]?.written ?? 0), 0)
            ])
        )
    )

    function signed(value: number): string {
        return value > 0 ? `+${value}` : String(value)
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
                        {cell?.written ?? ''}
                        {#if award !== 0}
                            <span class="award" class:gain={award > 0} class:loss={award < 0}
                                >{signed(award)}</span
                            >
                        {/if}
                    </td>
                {/each}
            </tr>
        {/each}
        <tr class="match">
            <th scope="row" title="Sticks and potatoes from every trick or no trick">Match</th>
            {#each columns as playerId (playerId)}
                {@const match = sheet.match[playerId] ?? 0}
                <td class="score" class:gain={match > 0} class:loss={match < 0}>
                    {match === 0 ? '' : signed(match)}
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
        {#if settled}
            <tr class="total">
                <th scope="row">Score</th>
                {#each columns as playerId (playerId)}
                    <td class="score">{signed(sheet.totals[playerId] ?? 0)}</td>
                {/each}
            </tr>
        {/if}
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

    .award {
        margin-left: 4px;
        font-size: 0.8em;
        font-weight: 700;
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
