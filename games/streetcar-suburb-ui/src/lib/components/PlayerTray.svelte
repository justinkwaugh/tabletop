<script lang="ts">
    import type { HydratedStreetcarPlayerState } from '@tabletop/streetcar-suburb'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { COLOR_NAMES, lineColors } from '$lib/board/palette.js'
    import PieceGlyph from './PieceGlyph.svelte'

    let { playerState }: { playerState: HydratedStreetcarPlayerState } = $props()

    const session = getGameSession()

    const playerId = $derived(playerState.playerId)
    const isActive = $derived(session.gameState.activePlayerIds.includes(playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerId)
    )
    const line = $derived(lineColors(playerState.color))
    const score = $derived(session.score(playerId))
    const spoken = $derived(
        `${session.lineName(playerId)} line${isWinner ? ', winner' : isActive ? ', playing' : ''}, ${score.total} points`
    )
</script>

<div
    class="card"
    class:raised={isActive || isWinner}
    style:--line={line.line}
    style:--line-dark={line.dark}
>
    <div class="band">
        <svg class="swatch" viewBox="0 0 28 10" aria-hidden="true">
            <path d="M2 5 H26" stroke={line.dark} stroke-width="8" stroke-linecap="round"></path>
            <path d="M2 5 H26" stroke={line.line} stroke-width="6" stroke-linecap="round"></path>
        </svg>
        <span class="name truncate">{session.getPlayerName(playerId)}</span>
        {#if isWinner}<span class="badge">Winner</span>{/if}
        <span class="total" aria-hidden="true">{score.total}</span>
        <span class="sr-only">{spoken}</span>
    </div>
    <div class="sheet" aria-hidden="true">
        <span class="label"></span>
        {#each score.colors as entry (entry.color)}
            <span class="head" title={COLOR_NAMES[entry.color]}
                ><PieceGlyph color={entry.color} size={18} /></span
            >
        {/each}
        <span class="label">houses</span>
        {#each score.colors as entry (entry.color)}
            <span class="count" class:none={entry.houses === 0}>{entry.houses}</span>
        {/each}
        <span class="label">cubes</span>
        {#each score.colors as entry (entry.color)}
            <span class="count" class:none={entry.cubes === 0}>{entry.cubes}</span>
        {/each}
        <span class="label points">points</span>
        {#each score.colors as entry (entry.color)}
            <span class="count points" class:none={entry.points === 0}>{entry.points}</span>
        {/each}
    </div>
    <div class="lines" aria-hidden="true">
        <span
            >{score.lines} separate line{score.lines === 1 ? '' : 's'} × −{session.gameState
                .penalty}</span
        >
        <span class="penalty">{score.penalty === 0 ? '0' : `−${score.penalty}`}</span>
    </div>
</div>

<style>
    .card {
        --rise: 1px;
        border-radius: 6px;
        background: var(--sc-panel);
        color: var(--sc-ink);
        box-shadow:
            inset 0 0 0 1px var(--sc-panel-edge),
            0 var(--rise) 0 rgb(0 0 0 / 0.3),
            0 calc(var(--rise) + 1px) 8px rgb(0 0 0 / 0.25);
        overflow: hidden;
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .raised {
        --rise: 4px;
        transform: translateY(-2px);
        box-shadow:
            inset 0 0 0 2px var(--line),
            0 var(--rise) 0 rgb(0 0 0 / 0.3),
            0 calc(var(--rise) + 1px) 10px rgb(0 0 0 / 0.3);
    }

    .band {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px 6px;
        border-bottom: 1px solid var(--sc-panel-rule);
    }

    .swatch {
        width: 28px;
        height: 10px;
        flex-shrink: 0;
    }

    .name {
        flex: 1;
        min-width: 0;
        font-size: 17px;
        font-weight: 700;
    }

    .badge {
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--line);
        color: #fff;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .total {
        font-size: 22px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }

    .sheet {
        display: grid;
        grid-template-columns: max-content repeat(4, 1fr);
        align-items: center;
        row-gap: 1px;
        padding: 6px 12px 4px;
        font-variant-numeric: tabular-nums;
    }

    .label {
        padding-right: 10px;
        font-size: 12px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--sc-ink-quiet);
    }

    .head,
    .count {
        text-align: center;
    }

    .count {
        font-size: 15px;
        font-weight: 600;
    }

    .count.none {
        color: var(--sc-ink-faint);
        font-weight: 400;
    }

    .points {
        padding-top: 2px;
        border-top: 1px solid var(--sc-panel-rule);
        color: var(--sc-ink);
    }

    .count.points {
        font-weight: 800;
    }

    .lines {
        display: flex;
        justify-content: space-between;
        padding: 2px 12px 8px;
        font-size: 13px;
        color: var(--sc-ink-quiet);
    }

    .penalty {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--sc-ink);
    }
</style>
