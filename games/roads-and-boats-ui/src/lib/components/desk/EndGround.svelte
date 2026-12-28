<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { wealthOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Name from '../ui/Name.svelte'
    import Ground from './Ground.svelte'

    const session = getGameSession()

    const winners = $derived(session.gameState.winningPlayerIds)
    const scores = $derived(
        session.gameState.players
            .map(({ playerId }) => ({ playerId, ...wealthOf(session.gameState, playerId) }))
            .toSorted(
                (a, b) =>
                    Number(winners.includes(b.playerId)) - Number(winners.includes(a.playerId)) ||
                    b.total - a.total
            )
    )
    const art = $derived(scores.some((score) => score.art > 0))
    const debt = $derived(scores.some((score) => score.debt > 0))
</script>

<Ground label="End of the game">
    {#if session.gameCall}
        <CalledGameEnding class="mx-auto" />
    {:else}
        <table>
            <thead>
                <tr>
                    <th></th><th>Riches</th><th>Wonder</th>
                    {#if art}<th>Art</th>{/if}{#if debt}<th>Bids</th>{/if}
                    <th>Points</th>
                </tr>
            </thead>
            <tbody>
                {#each scores as { playerId, goods, wonder, art: shows, debt: bids, total } (playerId)}
                    <tr>
                        <td><Name {playerId} /></td><td>{goods}</td><td>{wonder}</td>
                        {#if art}<td>{shows}</td>{/if}{#if debt}<td>{bids > 0 ? `−${bids}` : 0}</td
                            >{/if}
                        <td><b>{total}</b></td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</Ground>

<style>
    table {
        width: calc(100% - 20px);
        margin: 9px 10px 11px;
        border-collapse: collapse;
        font-size: 16px;
        font-variant-numeric: tabular-nums;
    }

    th,
    td {
        padding: 3px 0 3px 9px;
        text-align: right;
        white-space: nowrap;
    }

    th:first-child,
    td:first-child {
        width: 99%;
        max-width: 0;
        padding-left: 0;
        text-align: left;
    }

    th {
        font-size: 14px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-quiet);
    }

    tbody tr {
        border-top: 1.5px solid var(--rb-board-low);
    }

    td b {
        font: 900 20px/1 var(--rb-cut);
    }
</style>
