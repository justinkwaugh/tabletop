<script lang="ts">
    import { Contracts, MachineState, type HandResult } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bonusResultLine, gameDoublesLine } from '$lib/utils/announcementText.js'
    import { contractRequirement } from '$lib/utils/contractText.js'
    import { scoreBreakdown } from '$lib/utils/scoreBreakdown.js'
    import { declarerSide, defenderPoints } from '$lib/utils/scoreSheet.js'

    // `hand` is the hand's number; by default the hand just finished.
    let {
        result,
        hand,
        onclose
    }: { result: HandResult; hand?: number; onclose: () => void } = $props()

    const gameSession = getGameSession()
    const sheet = $derived(gameSession.scoreSheet)
    const columns = $derived(gameSession.seatsFromMe)
    const definition = $derived(Contracts[result.contract])
    const declarers = $derived(
        declarerSide(result)
            .map((playerId) => gameSession.getPlayerName(playerId))
            .join(' & ')
    )
    const names = { name: (playerId: string) => gameSession.getPlayerName(playerId) }
    const bonuses = $derived(result.bonuses ?? [])
    const kontras = $derived(result.gameDoubles ?? [])
    const breakdown = $derived(scoreBreakdown(result, columns, names))
    const perOpponent = $derived(breakdown?.lines.some((line) => line.points !== undefined))
    const lastHandScored = $derived(gameSession.machineState === MachineState.EndOfGame)
    const number = $derived(hand ?? gameSession.handsFinished)

    // The sheet shows at least this many hands before it scrolls.
    const HandsInView = 2
    const sheetRows = $derived(sheet.rows.length + (sheet.complete ? 0 : 1))

    function signed(value: number): string {
        return value > 0 ? `+${value}` : String(value)
    }

    // A wheel over the summary scrolls the score sheet instead of zooming the table behind it; a
    // pinch (ctrl-wheel) still zooms.
    function keepWheel(element: HTMLElement) {
        const keep = (event: WheelEvent) => {
            if (!event.ctrlKey) {
                event.stopPropagation()
            }
        }
        element.addEventListener('wheel', keep, { passive: true })
        return () => element.removeEventListener('wheel', keep)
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

<section class="summary" aria-label="Hand summary" {@attach keepWheel}>
    <header>
        <h2>Hand {number} · {definition.name}</h2>
        {#if result.playerPoints === undefined}
            <span class="verdict" class:made={result.made}
                >{result.givenUp ? 'Given up' : result.made ? 'Made' : 'Lost'}</span
            >
        {/if}
        <button type="button" class="close" aria-label="Close the hand summary" onclick={onclose}
            >×</button
        >
    </header>

    {#if result.givenUp}
        <p class="given-up">
            {declarers} gave up with the called King in the talon, paying each player.
        </p>
    {:else if result.playerPoints !== undefined}
        {@const points = result.playerPoints}
        <div class="each" style:--players={columns.length}>
            {#each columns as playerId (playerId)}
                {@const tricks = result.playerTricks?.[playerId] ?? 0}
                <div class="side">
                    <span class="who">{gameSession.getPlayerName(playerId)}</span>
                    <span class="count">{points[playerId] ?? 0}</span>
                    <span class="who">{tricks} {tricks === 1 ? 'trick' : 'tricks'}</span>
                </div>
            {/each}
        </div>
    {:else if result.declarerTricks !== undefined}
        {@const stoppedEarly = result.declarerTricks > (definition.tricksToTake ?? 0)}
        <div class="points">
            <div class="side">
                <span class="who">{declarers}</span>
                <span class="count">{result.declarerTricks}</span>
                <span class="who">{result.declarerTricks === 1 ? 'trick' : 'tricks'}</span>
            </div>
            <div class="needed">
                <span>needed</span>
                <strong>{contractRequirement(definition)}</strong>
            </div>
            <div class="side stopped">
                {#if stoppedEarly}<span>Play stopped once {declarers} failed.</span>{/if}
            </div>
        </div>
    {:else}
        <div class="points">
            <div class="side">
                <span class="who">{declarers}</span>
                <span class="count">{result.declarerPoints}</span>
            </div>
            <div class="needed">
                <span>needed</span>
                <strong>{contractRequirement(definition)}</strong>
            </div>
            <div class="side">
                <span class="who">Opponents</span>
                <span class="count">{defenderPoints(result)}</span>
            </div>
        </div>
    {/if}

    {#if breakdown}
        <section class="breakdown" aria-label="How the score was reached">
            {#if perOpponent}
                <div class="per">
                    <span>Scoring</span><span>{declarers}, from each opponent</span>
                </div>
            {/if}
            <ul class="bonuses" class:columns={perOpponent}>
                {#each breakdown.lines as line, index (index)}
                    <li>
                        <span>{line.text}</span>
                        {#if line.points !== undefined}
                            <span
                                class="score"
                                class:gain={line.points > 0}
                                class:loss={line.points < 0}>{signed(line.points)}</span
                            >
                        {/if}
                    </li>
                {/each}
            </ul>
            {#each breakdown.total as line, index (index)}
                <p class="total">{line}.</p>
            {/each}
        </section>
    {:else if kontras.length > 0 || bonuses.length > 0}
        <ul class="bonuses" aria-label="Kontras and bonuses">
            {#each kontras as entry (entry.defenderId ?? 'game')}
                <li>
                    <span
                        >{gameDoublesLine(entry, names)}{result.valat
                            ? ' (replaced by Valat)'
                            : ''}</span
                    >
                </li>
            {/each}
            {#each bonuses as bonus (`${bonus.bonus}:${bonus.side}`)}
                <li>
                    <span>{bonusResultLine(bonus)}</span>
                    <span class="score" class:gain={bonus.points > 0} class:loss={bonus.points < 0}
                        >{signed(bonus.points)}</span
                    >
                </li>
            {/each}
        </ul>
    {/if}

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
                    <th>Contract</th>
                    <th>Declarer</th>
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
                        <td>
                            {Contracts[shown.contract].name}
                            {#if shown.playerPoints === undefined}
                                <span class="mark" class:made={shown.made}
                                    >{shown.made ? '✓' : '✗'}</span
                                >
                            {/if}
                        </td>
                        <td>{gameSession.getPlayerName(shown.declarerId)}</td>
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

    .verdict {
        padding: 2px 12px;
        border-radius: 999px;
        font-weight: 700;
        background: #a33a2c;
    }

    .verdict.made {
        background: #2f7d4f;
    }

    .points {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 12px;
        text-align: center;
    }

    .each {
        display: grid;
        grid-template-columns: repeat(var(--players), 1fr);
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
        color: #f2c94c;
    }

    .needed {
        display: flex;
        flex-direction: column;
        font-size: 0.87em;
        opacity: 0.85;
    }

    .stopped {
        justify-content: center;
        font-size: 0.87em;
        opacity: 0.85;
    }

    .bonuses {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 0.85em;
    }

    /* Two columns where there is room, so a long breakdown leaves the sheet its height. */
    .bonuses.columns {
        display: block;
        columns: 18em;
        column-gap: 2em;
    }

    .bonuses.columns li {
        padding-bottom: 2px;
        break-inside: avoid;
    }

    .breakdown {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .per {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        font-size: 0.7em;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        opacity: 0.7;
    }

    .total {
        padding-top: 2px;
        border-top: 1px solid rgb(241 231 207 / 0.25);
        font-size: 0.85em;
        font-weight: 600;
    }

    .bonuses li {
        display: flex;
        justify-content: space-between;
        gap: 12px;
    }

    .given-up {
        text-align: center;
        opacity: 0.9;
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

    .mark {
        margin-left: 4px;
        color: #f0a093;
    }

    .mark.made {
        color: #8fdcaa;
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
