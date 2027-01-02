<script lang="ts">
    import { signed } from '$lib/model/signed.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lineColors } from '$lib/board/palette.js'
    import RideIcon from './RideIcon.svelte'

    // On a phone, each player's total over the game column, in their line's colour. Pressing one
    // turns to the players' cards.
    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()
</script>

<div class="strip">
    {#each session.gameState.players as { playerId, color } (playerId)}
        {@const line = lineColors(color)}
        {@const name = session.getPlayerName(playerId)}
        {@const total = session.score(playerId).total}
        <button
            type="button"
            class:active={session.gameState.activePlayerIds.includes(playerId)}
            style:--line={line.line}
            style:--line-dark={line.dark}
            aria-label={`${name}: ${total} points. Show the players`}
            onclick={onopen}
        >
            <RideIcon {color} width={22} />
            <span class="name">{name}</span>
            <span class="total">{signed(total)}</span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 8px;
        padding: 6px 8px 0;
    }

    button {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 7px;
        min-width: 0;
        height: 32px;
        padding: 0 10px 0 8px;
        border-radius: 7px;
        background: var(--line);
        box-shadow:
            inset 0 -2px 0 var(--line-dark),
            0 1px 4px rgb(0 0 0 / 0.4);
        color: #fff;
        text-shadow: 0 1px 0 rgb(0 0 0 / 0.25);
    }

    .active {
        box-shadow:
            inset 0 -2px 0 var(--line-dark),
            0 0 0 2px var(--sc-panel),
            0 1px 5px 2px rgb(0 0 0 / 0.4);
    }

    .name {
        flex: 1;
        overflow: hidden;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 14px;
        font-weight: 600;
    }

    .total {
        font: 400 20px / 1 var(--sc-display);
    }
</style>
