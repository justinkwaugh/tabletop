<script lang="ts">
    import { BoardSide, PlayerStatus } from '@tabletop/oath'
    import { avatarImage, boardGround, titleImage } from '$lib/images/boardImages.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // R-1.9 — each board still in the box, on the side it was saved on (R-8.7.2): its ground, its
    // title word and its portrait, as the seat panels draw a board. A tap rings one in gold, and
    // Confirm appears once one is picked.
    let gameSession = getGameSession()
    let draft = $derived(gameSession.boardPick)
    let busy = $derived(gameSession.busy)
    let picked = $derived(draft.picked)

    const statusOf = (side: BoardSide) =>
        side === BoardSide.Citizen ? PlayerStatus.Citizen : PlayerStatus.Exile
    const sideName = (side: BoardSide) => (side === BoardSide.Citizen ? 'Citizen' : 'Exile')
</script>

<div class="mb-2 flex flex-wrap gap-2" data-board-choice>
    {#each draft.boards as board (board.color)}
        {@const status = statusOf(board.side)}
        {@const on = picked?.color === board.color}
        <button
            type="button"
            class="board rounded-[6px] shadow-md disabled:opacity-40 {on
                ? 'ring-[3px] ring-oath-accent'
                : 'ring-1 ring-oath-control-hover hover:ring-oath-accent'}"
            style="--ground:{boardGround(status, board.color)}"
            aria-label="The {board.color} board, {sideName(board.side)} side up"
            aria-pressed={on}
            disabled={busy}
            onclick={() => draft.pick(board.color)}
        >
            <img class="word" src={titleImage(status)} alt="" />
            <img class="avatar" src={avatarImage(status, board.color)} alt="" />
        </button>
    {/each}
</div>
<!-- The gap above the answer row is the line's, since a pinned row sets its own margins (FitBox). -->
<p class="text-sm" class:mb-2={picked !== undefined}>
    {picked ? `The ${picked.color} board, ${sideName(picked.side)} side up.` : 'Choose your board.'}
</p>
{#if picked !== undefined}
    <div class="flex flex-wrap gap-2" data-answer-row>
        <button
            type="button"
            class="shrink-0 rounded bg-oath-primary text-oath-primary-text hover:bg-oath-primary-hover disabled:opacity-40
                   border-[1.5px] border-oath-primary-border px-3 py-1.5 text-sm font-semibold max-sm:min-h-11"
            disabled={busy}
            onclick={() => draft.confirm()}
        >
            Confirm
        </button>
    </div>
{/if}

<style>
    /* A board's strip, as its seat panel draws it: the title word left, the portrait right. */
    .board {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 140px;
        height: 54px;
        padding: 0 6px 0 8px;
        background: var(--ground);
    }
    .word {
        height: 26px;
        width: auto;
        min-width: 0;
        flex: 1 1 0;
        object-fit: contain;
        object-position: left;
    }
    .avatar {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        flex: none;
    }
</style>
