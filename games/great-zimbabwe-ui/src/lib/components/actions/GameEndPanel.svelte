<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { signed } from '$lib/utils/describe.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const table = $derived(session.standings.toSorted((a, b) => b.margin - a.margin))
    const winners = $derived(
        session.seats.filter((seat) => gameState.winningPlayerIds.includes(seat.playerId))
    )
</script>

<div class="end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else}
        <p class="winner gz-display">
            {#each winners as winner, index (winner.playerId)}
                {#if index > 0}<span>and</span>{/if}
                {#if winner.plaque}<img class="plaque" src={winner.plaque} alt="" />{/if}
                <span>{winner.name}</span>
            {/each}
            <span>{winners.length === 1 ? 'wins' : 'win'}</span>
        </p>
        <table>
            <thead>
                <tr><th></th><th>Points</th><th>Needed</th><th>Extra</th></tr>
            </thead>
            <tbody>
                {#each table as standing (standing.playerId)}
                    <tr class:won={gameState.winningPlayerIds.includes(standing.playerId)}>
                        <td class="name">{session.nameOf(standing.playerId)}</td>
                        <td>{standing.victoryPoints}</td>
                        <td>{standing.requirement}</td>
                        <td>{signed(standing.margin)}</td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</div>

<style>
    .end {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 10px 14px 12px;
    }
    .winner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        margin: 0;
        font-size: 22px;
        color: var(--gz-ochre);
    }
    .plaque {
        width: 34px;
        height: 34px;
        border-radius: 4px;
        object-fit: cover;
    }
    table {
        border-collapse: collapse;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
    }
    th {
        padding: 0 10px 2px;
        font-size: 12px;
        font-weight: 600;
        color: var(--gz-bone-dim);
        text-align: right;
    }
    td {
        padding: 2px 10px;
        text-align: right;
    }
    td.name {
        text-align: left;
        font-weight: 700;
    }
    tr.won td {
        color: var(--gz-ochre);
        font-weight: 700;
    }
</style>
