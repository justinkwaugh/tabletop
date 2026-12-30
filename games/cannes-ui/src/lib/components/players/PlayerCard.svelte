<script lang="ts">
    import { RODS_PER_PLAYER, type HydratedCannesPlayerState } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Schedule from '../desk/Schedule.svelte'
    import Ticket from '../ui/Ticket.svelte'

    let { player }: { player: HydratedCannesPlayerState } = $props()

    const session = getGameSession()
    const { playerId } = $derived(player)
    const isActive = $derived(session.gameState.activePlayerIds.includes(playerId))
    const left = $derived(player.rodsLeft())
</script>

<article
    class:active={isActive && !session.over}
    style:--fill={session.colorOf(playerId)}
    aria-label={session.getPlayerName(playerId)}
>
    <header>
        <b>{session.getPlayerName(playerId)}</b>
        <Ticket profit={player.score} />
    </header>
    <div class="body">
        <Schedule {player} day={42} />
        <span class="rods" role="img" aria-label="{left} rods left" title="{left} rods left"
            >{#each { length: RODS_PER_PLAYER } as _, index (index)}<i class:out={index >= left}
                ></i>{/each}</span
        >
    </div>
</article>

<style>
    header {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    b {
        min-width: 0;
        margin-bottom: -4px;
        padding: 3px 14px 4px 11px;
        overflow: hidden;
        rotate: -0.8deg;
        font-size: 17px;
        font-weight: 700;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--cn-ink);
        background: var(--cn-tape);
        clip-path: polygon(
            0 4%,
            100% 0,
            calc(100% - 4px) 26%,
            100% 52%,
            calc(100% - 4px) 76%,
            100% 100%,
            0 96%,
            4px 70%,
            0 44%,
            3px 22%
        );
    }

    .active b {
        background: var(--cn-gold);
    }

    .body {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    .rods {
        display: flex;
        gap: 3px;
    }

    i {
        width: 6px;
        height: 40px;
        border-radius: 1px;
        background: var(--fill);
    }

    /* A black rod would be lost on the film. */
    i:not(.out) {
        box-shadow: 0 0 0 1px #8d888a;
    }

    .out {
        border: 1.5px dashed #5b5759;
        background: none;
    }
</style>
