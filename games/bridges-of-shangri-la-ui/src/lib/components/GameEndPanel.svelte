<script lang="ts">
    import { decideWinners, WinDecider } from '@tabletop/bridges-of-shangri-la'
    import { CalledGameEnding, PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte'

    const session = getGameSession()
    const winners = $derived(session.gameState.winningPlayerIds)
    const standings = $derived(
        session.gameState.players
            .map(({ playerId, score }) => ({
                playerId,
                masters: score,
                students: session.gameState.board.numStudentsForPlayer(playerId)
            }))
            .toSorted((a, b) => b.masters - a.masters || b.students - a.students)
    )
    const DECIDERS: Partial<Record<WinDecider, string>> = {
        [WinDecider.Students]: 'tied on masters, with the most students',
        [WinDecider.NextTurn]: 'tied on masters and students, and would have played next',
        [WinDecider.Villages]: 'tied on masters, in the most villages'
    }
    const decidedBy = $derived(DECIDERS[decideWinners(session.gameState).decidedBy])
</script>

<div class="end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else}
        <h2>
            {#each winners as winnerId, index (winnerId)}
                {#if index > 0}and{/if}
                <PlayerName playerId={winnerId} />
            {/each}
            {winners.length > 1 ? 'share the win' : 'wins'}
        </h2>
        {#if decidedBy}<p>{decidedBy}</p>{/if}
        <table>
            <thead>
                <tr><th></th><th>Masters</th><th>Students</th></tr>
            </thead>
            <tbody>
                {#each standings as { playerId, masters, students } (playerId)}
                    <tr>
                        <td><PlayerName {playerId} /></td>
                        <td>{masters}</td>
                        <td>{students}</td>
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
        gap: 4px;
        align-items: center;
        padding: 8px 14px 6px;
        font:
            500 17px/1.25 'Bridges Body',
            system-ui,
            sans-serif;
    }

    h2 {
        font:
            26px/1.2 'Bridges Display',
            Georgia,
            serif;
    }

    th {
        padding: 0 14px;
        font-weight: 500;
    }

    td {
        padding: 3px 14px;
        border-top: 1px solid rgb(27 23 18 / 0.35);
        font-weight: 700;
        text-align: center;
    }

    td:first-child {
        text-align: left;
    }
</style>
