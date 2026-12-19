<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { LobbyPiece } from '$lib/model/session.svelte.js'
    import ActorPicker from './ActorPicker.svelte'

    const session = getGameSession()
    const piece = $derived(session.lobbyPiece)
    const placed = $derived(session.ghost !== undefined)

    function frame(shape: LobbyPiece): { width: number; height: number } {
        return {
            width: Math.max(...shape.cells.map((cell) => cell.x)) + 1,
            height: Math.max(...shape.cells.map((cell) => cell.y)) + 1
        }
    }
</script>

{#if session.lobbyists.length === 0}
    <p class="fc-prompt idle">No one at work today can lobby: that takes a lobbyist.</p>
{:else}
    {#if session.lobbyists.length > 1}
        <div class="fc-row">
            <span class="fc-label">Who</span>
            <ActorPicker staff={session.lobbyists} chosen={session.lobbyist} />
        </div>
    {/if}
    {#if session.lobbyist}
        <div class="fc-row">
            <span class="fc-label">Lay</span>
            <span class="pieces">
                {#each session.lobbyPieces as offer (offer.item)}
                    {@const size = frame(offer)}
                    <button
                        type="button"
                        class="piece"
                        class:on={piece?.item === offer.item}
                        class:park={offer.kind === 'park'}
                        disabled={!session.canAct || offer.left === 0}
                        aria-pressed={piece?.item === offer.item}
                        aria-label="{offer.name}, {offer.left} left"
                        title={offer.name}
                        onclick={() => session.chooseLobbyPiece(offer)}
                    >
                        <svg
                            viewBox="0 0 {size.width} {size.height}"
                            style:width="calc(var(--unit) * {size.width})"
                            style:height="calc(var(--unit) * {size.height})"
                            aria-hidden="true"
                        >
                            {#each offer.cells as cell (`${cell.x},${cell.y}`)}
                                <rect x={cell.x} y={cell.y} width="1" height="1"></rect>
                            {/each}
                        </svg>
                        <span class="left fc-caps">×{offer.left}</span>
                    </button>
                {/each}
            </span>
        </div>
    {/if}
    <p class="fc-prompt">
        {#if !session.lobbyist}
            Choose the lobbyist who goes to city hall.
        {:else if !piece}
            Choose a road or a park to lay.
        {:else if session.spots.length === 0}
            <span class="fc-warn">Nowhere within reach has room for it.</span>
        {:else if placed && piece.kind === 'road'}
            {#if session.canTurn}Choose the square again to turn the road.{/if}
            It opens after dinner. Tonight, driving past its construction counts as one more tile border.
        {:else if placed}
            {#if session.canTurn}Choose the square again to turn the park.{/if}
            Houses beside a park pay double.
        {:else}
            Choose a marked square for the {piece.kind}.
        {/if}
    </p>
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .idle {
        text-align: center;
    }
    .pieces {
        --unit: 13px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .piece {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 38px;
        padding: 4px 8px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 8px;
        background: #fdf6e3;
        color: var(--fc-ink);
        cursor: pointer;
    }
    .piece svg {
        display: block;
        fill: #858a8c;
        stroke: var(--fc-ink);
        stroke-width: 0.08;
    }
    .piece.park svg {
        fill: #5f9a55;
    }
    .piece.on {
        background: var(--fc-mustard);
    }
    .piece:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .left {
        font-size: 14px;
    }
</style>
