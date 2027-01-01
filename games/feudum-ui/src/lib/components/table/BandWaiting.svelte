<script lang="ts">
    import { MachineState } from '@tabletop/feudum'
    import SeatChip from '$lib/components/panel/SeatChip.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        on,
        lines,
        ring = false,
        low = false
    }: {
        on: readonly string[]
        lines: 1 | 2
        ring?: boolean
        low?: boolean
    } = $props()

    const gameSession = getGameSession()

    const Gap = 4
    /** Kept back, so that shares rounded up still stand on their line. */
    const Rounding = 0.5
    const Roomy = 240
    const Narrow = 300
    let rounds = $derived(
        low && on.length > 1 && gameSession.gameState.machineState === MachineState.Nourishing
    )
    let across = $state(0)
    let words = $state(0)

    const rim = $derived.by(() => {
        if (ring && on.length === 1) {
            return 'roomy'
        }
        return lines === 1
            ? across < Narrow
                ? 'tight'
                : 'close'
            : across < Roomy
              ? 'close'
              : 'roomy'
    })

    let widest = $derived.by(() => {
        if (lines === 1) {
            return 'max-content'
        }
        const beside = `(100% - ${words + Gap}px)`
        const shareOf = (count: number, room = '100%') =>
            `(${room} - ${(count - 1) * Gap + Rounding}px) / ${count}`
        const count = on.length
        const splits = [
            shareOf(count),
            ...(count > 1 ? [`min(${beside}, ${shareOf(count - 1)})`] : []),
            ...(count > 3 ? [shareOf(2, beside)] : [])
        ]
        return `max(${splits.join(', ')})`
    })
</script>

<div
    class="line"
    class:two={lines === 2}
    class:low
    class:rounds
    bind:clientWidth={across}
    style:--gap="{Gap}px"
    style:--widest={widest}
    data-header-waiting
>
    <span
        class="words"
        data-waiting-words
        bind:offsetWidth={words}
        {@attach gameSession.leavingAnimator.waitingWords}>Waiting on{' '}</span
    >
    {#each on as playerId, index (playerId)}
        {@const name = gameSession.getPlayerName(playerId)}
        {#if index > 0}
            <span class="sr-only">{index === on.length - 1 ? ' and ' : ', '}</span>
        {/if}
        <span
            class="seat"
            title={name}
            data-waiting-seat={name}
            {@attach gameSession.leavingAnimator.waitingChip(playerId)}
        >
            {#if rounds}
                {@const paint = gameSession.paintOf(playerId)}
                <span class="round" style:background={paint.fill} style:color={paint.ink}>
                    <span aria-hidden="true">{[...name][0]}</span><span class="sr-only">{name}</span
                    >
                </span>
            {:else}
                <SeatChip
                    {name}
                    paint={gameSession.paintOf(playerId)}
                    shortens
                    {ring}
                    {rim}
                    {low}
                />
            {/if}
        </span>
    {/each}
</div>

<style>
    .line {
        position: relative;
        display: flex;
        width: 100%;
        height: 100%;
        align-items: center;
        gap: var(--gap);
        line-height: 22px;
        white-space: nowrap;
    }

    .words {
        flex: none;
    }

    .seat {
        display: flex;
        flex: 1 1 0;
        min-width: 0;
        max-width: var(--widest);
    }

    .two {
        height: auto;
        flex-wrap: wrap;
        padding-top: 9px;
    }

    .two .seat {
        flex: 0 0 auto;
    }

    .two.low {
        padding-top: 2px;
        line-height: 18px;
    }

    .rounds .seat {
        flex: none;
    }

    .two.rounds .words {
        flex: 0 0 100%;
    }

    .two.rounds {
        row-gap: 1px;
    }

    .round {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        border: 1px solid var(--feudum-accent);
        border-radius: 999px;
        font: 700 12px/1 var(--feudum-font-number);
    }
</style>
