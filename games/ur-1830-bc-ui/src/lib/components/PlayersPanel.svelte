<script lang="ts">
    import {
        KINGDOMS,
        NATIONS,
        NationStatus,
        heldLand,
        landValue,
        markersLeft
    } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { VARIANTS, tableVariant } from '$lib/utils/variant.svelte.js'

    const LOOK_NAME = { board: 'Board', printed: 'Pencil', earth: 'Brown' }
    import PlayerSeal from './PlayerSeal.svelte'
    import PlayerCard from './printed/PlayerCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    // Seats in turn order, the viewer's own first.
    const players = $derived(
        gameState.players.map((player) => ({
            playerId: player.playerId,
            money: player.money,
            lands: heldLand(gameState, player.playerId).length,
            landValue: landValue(gameState, player.playerId),
            markersLeft: markersLeft(gameState, player.playerId),
            crownIds: gameState.kingdoms
                .filter((kingdom) => kingdom.monarchId === player.playerId)
                .map((kingdom) => kingdom.id),
            nations: gameState.nations
                .filter(
                    (nation) =>
                        nation.ownerPlayerId === player.playerId &&
                        nation.status === NationStatus.Independent
                )
                .map((nation) => NATIONS[nation.id].name)
        }))
    )
</script>

<div class="players">
    {#each players as player (player.playerId)}
        {#if tableVariant.current === 'printed'}
            <PlayerCard
                name={session.nameOf(player.playerId)}
                color={session.colors.getPlayerColor(player.playerId)}
                money={player.money}
                lands={player.lands}
                landValue={player.landValue}
                markersLeft={player.markersLeft}
                crowns={player.crownIds}
                nations={player.nations}
                primogeniture={gameState.primogeniture.holderId === player.playerId}
                active={gameState.activePlayerIds.includes(player.playerId)}
            />
        {:else}
            <PlayerSeal
                name={session.nameOf(player.playerId)}
                color={session.colors.getPlayerColor(player.playerId)}
                money={player.money}
                lands={player.lands}
                landValue={player.landValue}
                markersLeft={player.markersLeft}
                crowns={player.crownIds.map((id) => KINGDOMS[id].name)}
                nations={player.nations}
                primogeniture={gameState.primogeniture.holderId === player.playerId}
                active={gameState.activePlayerIds.includes(player.playerId)}
            />
        {/if}
    {/each}
    <div class="look" role="group" aria-label="Table look">
        <span>Look</span>
        {#each VARIANTS as variant (variant)}
            <button
                class:on={tableVariant.current === variant}
                onclick={() => tableVariant.set(variant)}>{LOOK_NAME[variant]}</button
            >
        {/each}
    </div>
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 4px 4px 12px;
    }
    .look {
        display: flex;
        gap: 6px;
        align-items: center;
        margin-top: 4px;
        color: var(--ur-text);
        font-size: 13px;
    }
    .look button {
        padding: 1px 10px;
        border: 1px solid currentColor;
        border-radius: 999px;
        opacity: 0.7;
    }
    .look button.on {
        opacity: 1;
        font-weight: 700;
        background: color-mix(in srgb, currentColor 18%, transparent);
    }
</style>
