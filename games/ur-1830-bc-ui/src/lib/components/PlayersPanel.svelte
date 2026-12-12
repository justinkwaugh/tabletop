<script lang="ts">
    import {
        KINGDOMS,
        NATIONS,
        NationStatus,
        heldInKingdom,
        landHoldings,
        landValue,
        markersLeft
    } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MARKET_ORDER } from '$lib/utils/landTypes.js'
    import PlayerSeal from './PlayerSeal.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    // Seats in turn order, the viewer's own first.
    const players = $derived(
        gameState.players.map((player) => ({
            playerId: player.playerId,
            money: player.money,
            landValue: landValue(gameState, player.playerId),
            landHoldings: landHoldings(gameState, player.playerId).toSorted(
                (a, b) => MARKET_ORDER.indexOf(a.type) - MARKET_ORDER.indexOf(b.type)
            ),
            markersLeft: markersLeft(gameState, player.playerId),
            // The states the player holds land in, those they rule first, then by land held.
            states: gameState.kingdoms
                .map((kingdom) => ({
                    kingdomId: kingdom.id,
                    held: heldInKingdom(gameState, player.playerId, kingdom.id),
                    monarch: kingdom.monarchId === player.playerId
                }))
                .filter((state) => state.held > 0)
                .toSorted(
                    (a, b) =>
                        Number(b.monarch) - Number(a.monarch) ||
                        b.held - a.held ||
                        KINGDOMS[a.kingdomId].number - KINGDOMS[b.kingdomId].number
                ),
            nations: gameState.nations
                .filter(
                    (nation) =>
                        nation.ownerPlayerId === player.playerId &&
                        nation.status === NationStatus.Independent
                )
                .map((nation) => nation.id),
            held: gameState.nations.flatMap((nation) => {
                const top = nation.offers.at(-1)
                return top?.playerId === player.playerId && !nation.ownerPlayerId
                    ? [{ nation: NATIONS[nation.id].name, amount: top.amount }]
                    : []
            })
        }))
    )
</script>

<div class="players">
    {#each players as player (player.playerId)}
        <PlayerSeal
            name={session.nameOf(player.playerId)}
            color={session.colors.getPlayerColor(player.playerId)}
            money={player.money}
            landValue={player.landValue}
            landHoldings={player.landHoldings}
            markersLeft={player.markersLeft}
            states={player.states}
            nations={player.nations}
            held={player.held}
            primogeniture={gameState.primogeniture.holderId === player.playerId}
            active={gameState.activePlayerIds.includes(player.playerId)}
        />
    {/each}
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 12px;
        /* Room for the active seal's outline (4px + 2px offset). */
        padding: 8px 8px 12px;
    }
</style>
