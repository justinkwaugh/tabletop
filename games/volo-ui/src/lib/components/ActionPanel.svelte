<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'
    import { cloudOutline, SIDE_BULGE } from './cloudOutline.js'

    const session = getGameSession()

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)

    const lastEntry = $derived(historyEntries(session.actions).at(-1))

    const prompt = $derived.by(() => {
        if (session.canKeep) return 'Choose the region to keep'
        if (session.heldLine.length > 0) {
            if (session.destinations.length === 0) return 'Tap the far end of the line'
            return session.heldLine.length > 1 ? 'Choose where they fly' : 'Choose where it flies'
        }
        if (session.canAdd && session.canFly) return 'Add a bird or fly'
        if (session.canAdd) return 'Add a bird'
        if (session.canFly) return 'Choose birds to fly'
        if (session.canPass) return 'No move left'
        return undefined
    })

    // Pass finishes the sentence when there is something else to do, and stands alone when not.
    const passAlone = $derived(!session.canKeep && !session.canAdd && !session.canFly)

    // A cloud the width of the column: low billows along its top, each about this wide, the text
    // in its body below them.
    const BILLOW_WIDTH = 160
    const BILLOW_HEIGHT = 20
    // Room above the body for the tallest billow standing on a raised tuft, and for its rim.
    const TOP = 29
    // A soft blue rim, a step deeper than the board's band, so the cloud's shape reads on the
    // table without drawing the eye.
    const RIM = 2
    // Keeps the bulge of the sides and bottom, and the rim's outer half, inside the panel.
    const EDGE = SIDE_BULGE + RIM / 2 + 0.5
    const SEED = 5
    let width = $state(0)
    let height = $state(0)
    const billows = $derived(Math.max(3, Math.min(14, Math.round(width / BILLOW_WIDTH))))
</script>

{#snippet content()}
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || !prompt}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for turn'}</span>
        {/if}
    {:else}
        <span>{prompt}</span>
        {#if session.canPass}
            {#if !passAlone}<span>or</span>{/if}
            <button type="button" class="pass" onclick={() => session.pass()}>Pass</button>
        {/if}
    {/if}
{/snippet}

<!-- One row: the last move while you wait, the prompt on your turn. -->
<div
    class="panel"
    style:padding-top="{TOP + 4}px"
    {@attach holdTallest}
    bind:clientWidth={width}
    bind:clientHeight={height}
>
    {#if width > 0}
        {@const outline = cloudOutline(EDGE, width - EDGE, TOP, height - EDGE, SEED, {
            billows,
            tallest: BILLOW_HEIGHT
        })}
        <svg class="backdrop" {width} {height} aria-hidden="true">
            <path class="cloud" d={outline} stroke-width={RIM}></path>
        </svg>
    {/if}
    <div class="body">{@render content()}</div>
</div>

<style>
    /* The text sits in the cloud's body, under the billows. */
    .panel {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        min-height: 50px;
        padding: 4px 16px 12px;
        text-align: center;
        font-size: 18px;
        letter-spacing: 0.02em;
        color: var(--volo-ink);
    }

    .backdrop {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .cloud {
        fill: #ffffff;
        stroke: var(--volo-cloud-rim);
    }

    .body {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        width: 100%;
    }

    .pass {
        border-radius: 8px;
        padding: 0 8px;
        border: 2px solid var(--volo-ink);
        font-size: inherit;
    }

    @media (hover: hover) {
        .pass:hover {
            background: var(--volo-panel-hover);
        }
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 16px;
        }
    }
</style>
