<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const gameSession = getGameSession()
</script>

<!-- Contract, Look: board look: the player's own board look, a button beside the board's zoom and
     full-screen buttons, dressed as their bar. Pressing it switches the ground at once and saves the
     choice to the player's account; it changes nothing in the game. The zoom bar stands in the
     board's bottom-left corner, 108 px wide: three 24 px buttons 8 px apart, 8 px of padding and a
     2 px border each side. -->
<button
    type="button"
    class="board-look bg-rtr-control border-rtr-control-edge text-rtr-control-ink absolute bottom-0 left-[112px] flex touch-manipulation items-center rounded-lg border-2 px-2 py-1"
    aria-label="Board look: {gameSession.boardLook}"
    onclick={() => gameSession.toggleBoardLook()}
    data-board-look-button
>
    <!-- A folded map. -->
    <svg
        class="h-[24px] w-[24px]"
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
