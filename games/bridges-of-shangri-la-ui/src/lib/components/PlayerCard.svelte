<script lang="ts">
    import type { HydratedBridgesPlayerState } from '@tabletop/bridges-of-shangri-la'
    import { GuildScholars } from '$lib/art/scholars.js'
    import { DisciplinesByDepth } from '$lib/board/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { DisciplineNames, plural } from '$lib/utils/names.js'
    import ScholarIcon from './ScholarIcon.svelte'

    let { player }: { player: HydratedBridgesPlayerState } = $props()

    const session = getGameSession()
    const playerId = $derived(player.playerId)
    const tone = $derived(session.toneOf(playerId))
    const active = $derived(
        !session.gameState.result && session.gameState.activePlayerIds.includes(playerId)
    )
    const students = $derived(session.gameState.board.numStudentsForPlayer(playerId))
    const scholar = $derived(GuildScholars[session.colors.getPlayerColor(playerId)])
    const status = $derived.by(() => {
        if (session.gameState.winningPlayerIds.includes(playerId) && session.gameState.result) {
            return 'wins'
        }
        if (!active) return undefined
        return session.isInDeployment ? 'deploying' : 'to play'
    })
</script>

<article
    class="card"
    style:--face={session.colors.getPlayerBgColorValue(playerId)}
    style:--text={session.colors.getPlayerTextColorValue(playerId)}
>
    <header>
        <div class="title">
            <div class="name">{session.getPlayerName(playerId)}</div>
            <div class="counts">
                {plural(player.score, 'master')}, {plural(students, 'student')}
            </div>
            {#if status}<div class="status">{status}</div>{/if}
        </div>
        {#if scholar}<img src={scholar} alt="" />{/if}
    </header>
    <div class="supply">
        {#each DisciplinesByDepth as discipline (discipline)}
            {@const count = player.pieces[discipline]}
            <div
                class="pile"
                class:empty={count === 0}
                title="{DisciplineNames[discipline]}: {count} in supply"
            >
                <ScholarIcon {discipline} {tone} size={33} />
                <span>{count}</span>
            </div>
        {/each}
    </div>
</article>

<style>
    .card {
        position: relative;
        margin-top: 14px;
        border-radius: 8px;
        background: #fde3b4;
        color: #1b1712;
        text-align: left;
    }

    header {
        position: relative;
        display: flex;
        min-height: 88px;
        border-radius: 8px 8px 0 0;
        background: var(--face);
        color: var(--text);
    }

    .title {
        position: relative;
        z-index: 1;
        min-width: 0;
        padding: 9px 112px 8px 13px;
    }

    .name {
        overflow: hidden;
        font:
            25px/1.1 'Bridges Display',
            Georgia,
            serif;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .counts {
        margin-top: 2px;
        font:
            500 16px/1.2 'Bridges Body',
            system-ui,
            sans-serif;
    }

    .status {
        display: inline-block;
        margin-top: 4px;
        padding: 1px 8px 2px;
        border-radius: 4px;
        background: var(--text);
        color: var(--face);
        font:
            700 14px/1.2 'Bridges Body',
            system-ui,
            sans-serif;
    }

    header img {
        position: absolute;
        right: 4px;
        bottom: 0;
        width: 116px;
        max-width: none;
        height: 98px;
        object-fit: contain;
        object-position: right bottom;
        pointer-events: none;
    }

    .supply {
        display: flex;
        justify-content: space-between;
        padding: 8px 11px 6px;
        border-top: 2px solid #1b1712;
    }

    .pile {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        font:
            700 16px/1 'Bridges Body',
            system-ui,
            sans-serif;
    }

    .pile.empty {
        opacity: 0.3;
    }
</style>
