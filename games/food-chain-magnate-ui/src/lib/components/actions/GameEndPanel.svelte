<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { list } from '$lib/utils/describe.js'
    import { money } from '$lib/utils/staff.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const table = $derived(
        gameState.players
            .map((player) => ({
                playerId: player.playerId,
                cash: player.cash,
                chain: session.chain(player.playerId),
                bankrupt: gameState.bankrupt.includes(player.playerId),
                won: gameState.winningPlayerIds.includes(player.playerId)
            }))
            .toSorted((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || b.cash - a.cash)
    )
    const winners = $derived(table.filter((row) => row.won))
</script>

<div class="end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else}
        <p class="winner fc-script">
            {#if winners.length === table.length && table.length > 1}
                Everybody went bankrupt
            {:else}
                {list(winners.map((row) => session.nameOf(row.playerId)))}
                {winners.length === 1 ? 'is the food chain magnate' : 'are the food chain magnates'}
            {/if}
        </p>
        <ol>
            {#each table as row (row.playerId)}
                <li class:won={row.won}>
                    <img src={row.chain.art.logo} alt="" />
                    <span class="name">{session.nameOf(row.playerId)}</span>
                    <span class="cash fc-caps">{row.bankrupt ? 'Bankrupt' : money(row.cash)}</span>
                </li>
            {/each}
        </ol>
    {/if}
</div>

<style>
    .end {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 8px 14px 12px;
    }
    .winner {
        margin: 0;
        font-size: 28px;
        line-height: 1.2;
        color: var(--fc-red);
        text-align: center;
    }
    ol {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px 10px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 3px 12px 3px 3px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 999px;
        background: #fdf6e3;
    }
    li.won {
        background: var(--fc-mustard);
    }
    img {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1.5px solid var(--fc-ink);
        object-fit: cover;
    }
    .name {
        font-weight: 600;
    }
    .cash {
        font-size: 17px;
    }
</style>
