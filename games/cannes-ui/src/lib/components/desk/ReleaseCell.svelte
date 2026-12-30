<script lang="ts">
    import { countItems } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { titled } from '$lib/words/itemWords.js'
    import CellHead from './CellHead.svelte'

    const session = getGameSession()
    const { layout } = session
    const count = $derived(countItems(session.movies))
    const reachesCannes = $derived(session.network?.reachesCannes() ?? false)
    const words = $derived.by(() => {
        if (reachesCannes && session.producing) return 'No movie yet'
        const reach = reachesCannes ? 'in reach' : 'out of reach'
        return layout.compact ? titled(reach) : `Cannes is ${reach}`
    })
</script>

{#if session.canRelease}
    <button
        type="button"
        class="cell release"
        class:short={layout.compact || layout.fine}
        class:rows={layout.compact}
        onclick={() => session.startReleasing()}
        ><span>Release</span><b>{count} · €{session.gameState.profitOf(session.movies)}</b></button
    >
{:else}
    <div
        class="cell idle"
        class:short={layout.compact || layout.fine}
        class:rows={layout.compact}
        class:tiny={layout.small || layout.sideways}
        class:blocked={count > 0 && !reachesCannes}
    >
        <CellHead name="Release" />
        <span class="why">{words}</span>
    </div>
{/if}

<style>
    .cell {
        display: grid;
        min-width: 0;
        border: 2px solid transparent;
        border-radius: 5px;
        color: var(--cn-ink);
    }

    .idle {
        grid-template-rows: auto minmax(0, 1fr);
        gap: 2px;
        padding: 4px 6px 5px;
        background: #ede7d5;
    }

    .why {
        font-size: 14px;
        line-height: 16px;
        text-wrap: balance;
        color: var(--cn-quiet);
    }

    .blocked .why {
        font-weight: 600;
        color: var(--cn-pencil);
    }

    .release {
        place-content: center;
        border-color: var(--cn-ink);
        color: #fff;
        font-family: var(--cn-title);
        font-size: 20px;
        line-height: 1.2;
        text-align: center;
        background: var(--cn-pencil);
        touch-action: manipulation;
    }

    .release b {
        font-weight: 400;
    }

    .short {
        padding: 2px 5px 3px;
    }

    .short .why {
        font-size: 13px;
        line-height: 14px;
    }

    .release.short {
        font-size: 17px;
    }

    .rows {
        gap: 0;
        padding: 1px 4px;
    }

    .release.rows {
        padding: 0;
        font-size: 14px;
        line-height: 17px;
    }

    .tiny .why {
        font-size: 12px;
        line-height: 12px;
    }

    .release:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: 1px;
    }

    @media (hover: hover) {
        .release:hover {
            background: #dd3d25;
        }
    }
</style>
