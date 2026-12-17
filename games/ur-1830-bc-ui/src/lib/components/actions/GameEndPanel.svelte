<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { EndReason, landValue, wealth } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const standings = $derived(
        gameState.players
            .map((player) => ({
                playerId: player.playerId,
                money: player.money,
                land: landValue(gameState, player.playerId),
                wealth: wealth(gameState, player.playerId)
            }))
            .toSorted((a, b) => b.wealth - a.wealth)
    )

    const reason = $derived(
        gameState.endReasons.includes(EndReason.Revolution)
            ? 'Revolution has toppled a state.'
            : 'The barbarians have invaded the land between the rivers.'
    )
</script>

<div class="end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else}
        <p class="reason">{reason}</p>
        <p class="winners">
            {gameState.winningPlayerIds.map((playerId) => session.nameOf(playerId)).join(' and ')}
            {gameState.winningPlayerIds.length > 1 ? 'share the victory' : 'is the wealthiest'}
        </p>
        <table>
            <tbody>
                {#each standings as standing (standing.playerId)}
                    <tr class:won={gameState.winningPlayerIds.includes(standing.playerId)}>
                        <td>{session.nameOf(standing.playerId)}</td>
                        <td>{standing.money} silver</td>
                        <td>{standing.land} in land</td>
                        <td class="total">{standing.wealth} SPL</td>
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
        color: var(--ur-bitumen);
    }
    p {
        margin: 0;
    }
    .winners {
        font-family: 'Ur Cinzel', serif;
        font-size: 20px;
        font-weight: 700;
    }
    table {
        border-collapse: collapse;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
    }
    td {
        padding: 2px 10px;
    }
    .total {
        font-weight: 700;
        text-align: right;
    }
    tr.won {
        background: color-mix(in srgb, var(--ur-gold) 35%, transparent);
    }
</style>
