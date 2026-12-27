<script lang="ts">
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Legend from './Legend.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const session = getGameSession()
    // Full screen draws a second header in its dialog; each anchors its own rules reference.
    const uid = $props.id()
    const headerId = `sc-header-${uid}`

    const acting = $derived(session.gameState.activePlayerIds[0])
    const IN = { duration: 200 }
    const OUT = { duration: 120 }
</script>

<div id={headerId} class="header">
    <div class="title">
        {#if session.isViewingHistory}
            <div in:fade={IN} out:fade={OUT}>History</div>
        {:else if session.gameState.result || session.gameCall}
            <div in:fade={IN} out:fade={OUT}>End of game</div>
        {:else if session.isMyTurn}
            <div in:fade={IN} out:fade={OUT}>Your turn</div>
        {:else if acting !== undefined}
            <div in:fade={IN} out:fade={OUT}>
                <span class="name">{session.getPlayerName(acting)}</span><span>’s&nbsp;turn</span>
            </div>
        {/if}
    </div>
    <div class="controls">
        <UndoRedo />
        <Legend reference={`#${headerId}`} />
    </div>
</div>

<style>
    .header {
        position: relative;
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 40px;
        padding: 0 10px 0 14px;
    }

    .title {
        display: grid;
        flex: 1;
        min-width: 0;
        font: 400 20px / 1.2 var(--sc-display);
        white-space: nowrap;
    }

    .title > * {
        display: flex;
        grid-area: 1 / 1;
        min-width: 0;
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .controls {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 2px;
    }

    .controls :global(.chip) {
        margin-left: 6px;
    }

    @media (width < 40rem) {
        .header {
            gap: 6px;
            min-height: 36px;
            padding: 0 7px 0 11px;
        }

        .title {
            font-size: 17px;
        }
    }

    /* Beside the board on the smallest phones held sideways, which are wider than that. */
    @container turn (width < 250px) {
        .header {
            gap: 6px;
            padding: 0 7px 0 11px;
        }

        .title {
            font-size: 17px;
        }
    }
</style>
