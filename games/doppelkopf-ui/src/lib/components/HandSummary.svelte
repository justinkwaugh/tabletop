<script lang="ts">
    import { MachineState, Side, type HandResult } from '@tabletop/doppelkopf'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pointsTo, resultTitle, scoreItemText, scoringSide, signed } from '$lib/utils/scoreText.js'
    import { SideNames } from '$lib/utils/sideText.js'

    // `hand` is the hand's number; by default the hand just finished.
    let {
        result,
        hand,
        onclose
    }: { result: HandResult; hand?: number; onclose: () => void } = $props()

    const gameSession = getGameSession()
    const sheet = $derived(gameSession.scoreSheet)
    const columns = $derived(gameSession.seatsFromMe)
    const names = { name: (playerId: string) => gameSession.getPlayerName(playerId) }
    const told = $derived(scoringSide(result))
    const lastHandScored = $derived(gameSession.machineState === MachineState.EndOfGame)
    const number = $derived(hand ?? gameSession.handsFinished)

    const Sides = [Side.Re, Side.Kontra]

    // The sheet shows at least this many hands before it scrolls.
    const HandsInView = 2
    const sheetRows = $derived(sheet.rows.length + (sheet.complete ? 0 : 1))

    function playersOf(side: Side): string {
        return columns
            .filter((playerId) => result.rePlayerIds.includes(playerId) === (side === Side.Re))
            .map(names.name)
            .join(' & ')
    }

    // The hand's row in view: the latest at the foot, or an earlier one opened from the history.
    function keepHandInView(element: HTMLElement) {
        void sheet.rows.length
        const row = element.querySelector<HTMLElement>('tr.latest')
        if (hand === undefined || !row) {
            element.scrollTop = element.scrollHeight
            return
        }
        element.scrollTop = row.offsetTop - element.clientHeight / 2
    }
</script>

<section class="summary" aria-label="Hand summary">
    <header>
        <h2>Hand {number} · {resultTitle(result)}</h2>
        <button type="button" class="close" aria-label="Close the hand summary" onclick={onclose}
            >×</button
        >
    </header>

    <div class="points">
        {#each Sides as side (side)}
            <div class="side" class:winner={result.winner === side}>
                <span class="who"><strong>{SideNames[side]}</strong> {playersOf(side)}</span>
                <span class="count">{result.points[side]}</span>
            </div>
        {/each}
    </div>

    <section class="breakdown" aria-label="How the score was reached">
        <ul class="items">
            {#each result.items as item, index (index)}
                {@const points = pointsTo(item, told)}
                <li>
                    <span>{scoreItemText(item, names)}</span>
                    <span class="score" class:gain={points > 0} class:loss={points < 0}
                        >{signed(points)}</span
                    >
                </li>
            {/each}
            <li class="total">
                <span
                    >{SideNames[told]}, each{result.solo ? '; three times for the soloist' : ''}</span
                >
                <span class="score">{signed(told === Side.Re ? result.value : -result.value)}</span>
            </li>
        </ul>
    </section>

    <h3>{lastHandScored ? 'Final scores' : 'Scores so far'}</h3>
    <div
        class="sheet"
        style:--hands-in-view={Math.min(sheetRows, HandsInView)}
        {@attach keepHandInView}
    >
        <table>
            <thead>
                <tr>
                    <th class="num">#</th>
                    <th>Result</th>
                    <th>Re</th>
                    {#each columns as playerId (playerId)}
                        <th
                            class="score"
                            style:--seat={gameSession.colors.getPlayerBgColorValue(playerId)}
                        >
                            {gameSession.getPlayerName(playerId)}
                        </th>
                    {/each}
                </tr>
            </thead>
            <tbody>
                {#if !sheet.complete}
                    <tr>
                        <td class="num">…</td>
                        <td class="loading" colspan={2 + columns.length}>Reading earlier hands…</td>
                    </tr>
                {/if}
                {#each sheet.rows as row (row.hand)}
                    {@const shown = row.result}
                    <tr class:latest={row.hand === number}>
                        <td class="num">{row.hand}</td>
                        <td>{resultTitle(shown)}</td>
                        <td>{shown.rePlayerIds.map(names.name).join(' & ')}</td>
                        {#each columns as playerId (playerId)}
                            {@const change = shown.scoreChanges[playerId] ?? 0}
                            <td class="score" class:gain={change > 0} class:loss={change < 0}>
                                {signed(change)}
                            </td>
                        {/each}
                    </tr>
                {/each}
            </tbody>
            <tfoot>
                <tr>
                    <td></td>
                    <td colspan="2">Total</td>
                    {#each columns as playerId (playerId)}
                        <td class="score">{sheet.totals[playerId]}</td>
                    {/each}
                </tr>
            </tfoot>
        </table>
    </div>
</section>

<style>
    .summary {
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-sizing: border-box;
        width: var(--summary-width, 766px);
        max-height: var(--summary-height, 420px);
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 16px 22px;
        font-size: calc(1.15rem * var(--summary-scale, 1));
        border-radius: 14px;
        background: rgb(16 28 20);
        border: 1px solid rgb(242 201 76 / 0.35);
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        color: #f1e7cf;
    }

    header {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .close {
        width: 1.6em;
        height: 1.6em;
        border-radius: 50%;
        font-size: 1.1em;
        line-height: 1;
        opacity: 0.75;
    }

    .close:hover {
        opacity: 1;
        background: rgb(241 231 207 / 0.15);
    }

    h2 {
        flex: 1;
        font-size: 1.3em;
        font-weight: 700;
    }

    h3 {
        font-size: 0.75em;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.7;
    }

    .points {
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: center;
        gap: 12px;
        text-align: center;
    }

    .side {
        display: flex;
        flex-direction: column;
    }

    .who {
        font-size: 0.87em;
        opacity: 0.85;
    }

    .count {
        font-size: 2.4em;
        font-weight: 700;
        line-height: 1.1;
    }

    .side.winner .count {
        color: #f2c94c;
    }

    /* Two columns where there is room, so a long breakdown leaves the sheet its height. */
    .items {
        columns: 18em;
        column-gap: 2em;
        font-size: 0.85em;
    }

    .items li {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 2px;
        break-inside: avoid;
    }

    .items .total {
        column-span: all;
        padding-top: 2px;
        border-top: 1px solid rgb(241 231 207 / 0.25);
        font-weight: 600;
    }

    /* Only the sheet shrinks, down to its head, its total and two hands; past that the whole
       summary scrolls. */
    .summary > :not(.sheet) {
        flex-shrink: 0;
    }

    .sheet {
        --row: calc(1.35em + 6px);
        min-height: calc((var(--hands-in-view) + 2) * var(--row) + 4px);
        overflow: auto;
        overscroll-behavior: contain;
        scrollbar-width: auto;
        scrollbar-color: rgb(241 231 207 / 0.55) rgb(241 231 207 / 0.08);
    }

    table {
        width: 100%;
        /* Collapsed borders would scroll away from the sticky head and total. */
        border-collapse: separate;
        border-spacing: 0;
        font-size: 0.9em;
        line-height: 1.5;
    }

    th,
    td {
        padding: 3px 6px;
        text-align: left;
        white-space: nowrap;
    }

    /* Just past the edge: the scaled table rounds positions, and hands would show in the gap. */
    thead th {
        position: sticky;
        top: -2px;
        background: rgb(16 28 20);
        font-weight: 600;
    }

    th.score {
        border-bottom: 3px solid var(--seat);
    }

    /* A colour, not opacity, which would let the hands show through the sticky head. */
    .num {
        width: 2em;
        color: rgb(241 231 207 / 0.7);
    }

    .loading {
        font-style: italic;
        opacity: 0.7;
    }

    .score {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    .gain {
        color: #8fdcaa;
    }

    .loss {
        color: #f0a093;
    }

    .latest {
        background: rgb(242 201 76 / 0.12);
    }

    tfoot td {
        position: sticky;
        bottom: -2px;
        background: rgb(16 28 20);
        border-top: 1px solid rgb(241 231 207 / 0.4);
        font-weight: 700;
    }
</style>
