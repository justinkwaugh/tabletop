<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        expanded
    }: {
        // Full screen, where the zoom bar stands 8 px in from the dialog's corner.
        expanded: boolean
    } = $props()

    const gameSession = getGameSession()
</script>

<!-- Contract, Map, Board look: the player's own board look, one button beside the map's zoom and
     full-screen buttons, dressed as their bar. Pressing it switches the ground at once and saves the
     choice to the player's account; it changes nothing in the game, so a save in flight does not
     hold it. The zoom bar stands in the wrapper's top-left corner, 108 px wide: three 24 px buttons
     8 px apart, 8 px of padding and a 2 px border each side. -->
<button
    type="button"
    class="board-look"
    class:expanded
    aria-label="Board look: {gameSession.boardLook}"
    onclick={() => gameSession.toggleBoardLook()}
    data-board-look-button
>
    <!-- A folded map. -->
    <svg
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        fill="none"
        viewBox="0 0 24 24"
    >
        <path
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11v13.5"
        ></path>
    </svg>
</button>

<style>
    /* Level with the zoom bar and 4 px past its right end, as tall as it: 24 px of icon, 4 px of
       padding above and below and a 2 px border. Above the map, which pans beneath it. */
    .board-look {
        position: absolute;
        top: 0;
        left: 112px;
        z-index: 1;
        display: flex;
        align-items: center;
        padding: 4px 8px;
        border: 2px solid var(--pr-control-edge);
        border-radius: 8px;
        background: var(--pr-control);
        color: var(--pr-control-ink);
        touch-action: manipulation;
    }

    /* In full screen the zoom bar keeps an 8 px margin from the dialog's corner. */
    .board-look.expanded {
        top: 8px;
        left: 120px;
    }

    .board-look svg {
        display: block;
        width: 24px;
        height: 24px;
    }
</style>
