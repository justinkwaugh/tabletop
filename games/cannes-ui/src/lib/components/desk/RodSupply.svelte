<script lang="ts">
    import { RODS_PER_PLAYER, RODS_PER_TURN } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { size }: { size: 'large' | 'low' | 'bare' } = $props()

    const session = getGameSession()
    const left = $derived(session.me?.rodsLeft() ?? 0)
    const moves = $derived(RODS_PER_TURN - session.gameState.turn.rods)
</script>

<div
    class="supply {size}"
    role="img"
    aria-label="{left} rods left, {moves} to place or move this turn"
>
    <span class="rods"
        >{#each { length: RODS_PER_PLAYER } as _, index (index)}<i
                class:out={index >= left}
                style:background={index < left ? session.colorOf(session.me?.playerId) : undefined}
            ></i>{/each}</span
    >
    {#if size !== 'bare'}<span class="words">{moves} of {RODS_PER_TURN} moves left</span>{/if}
</div>

<style>
    .supply {
        display: grid;
        flex: none;
        gap: 6px;
        justify-items: center;
    }

    .rods {
        display: flex;
        gap: 5px;
    }

    i {
        width: 13px;
        height: 78px;
        border: 1.5px solid var(--cn-ink);
        border-radius: 1px;
        box-shadow: 1px 2px 0 #b9b19b;
    }

    .out {
        border: 1.5px dashed var(--cn-off);
        box-shadow: none;
    }

    .words {
        font-size: 16px;
        font-weight: 600;
        line-height: 18px;
    }

    .low {
        gap: 3px;
    }

    .low i {
        width: 9px;
        height: 28px;
    }

    .low .words {
        font-size: 14px;
        line-height: 16px;
    }

    .bare .rods {
        gap: 3px;
    }

    .bare i {
        width: 7px;
        height: 38px;
    }
</style>
