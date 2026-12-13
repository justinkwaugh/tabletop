<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardSheet } from '$lib/utils/cardSheet.js'
    import { modal } from '$lib/utils/modal.js'
    import Holder from '../players/Holder.svelte'

    const PIECE_SQUARE_PX = 22

    const session = getGameSession()

    const sheet = $derived(
        session.shownCard ? cardSheet(session.gameState, session.shownCard) : undefined
    )
    function close() {
        session.shownCard = undefined
    }
</script>

{#if sheet}
    <dialog
        class="detail gz-table"
        aria-label={sheet.name}
        data-testid="gz-card"
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="sheet">
            <header>
                <h2 class="gz-display">{sheet.name}</h2>
                <button type="button" class="gz-button quiet" onclick={close}>Close</button>
            </header>
            <div class="gz-frieze"></div>
            <div class="body">
                <div class="art" class:tall={sheet.tall}>
                    <img src={sheet.art} alt="" />
                </div>
                <dl>
                    <div class="row">
                        <dt>{sheet.holding}</dt>
                        <dd>
                            {#if sheet.holderId}
                                <Holder playerId={sheet.holderId} size={26} />
                            {:else}
                                nobody yet
                            {/if}
                        </dd>
                    </div>
                    {#each sheet.facts as fact (fact.label)}
                        <div class="row">
                            <dt>{fact.label}</dt>
                            <dd class:pieced={fact.piece !== undefined}>
                                {#if fact.piece}
                                    {@const piece = fact.piece}
                                    <span class="pieces">
                                        {#each { length: piece.count }, index (index)}
                                            <img
                                                class="piece"
                                                class:placed={index >= piece.left}
                                                src={piece.art}
                                                alt=""
                                                style:width="{piece.width * PIECE_SQUARE_PX}px"
                                                style:height="{piece.height * PIECE_SQUARE_PX}px"
                                            />
                                        {/each}
                                    </span>
                                {/if}
                                <span>{fact.text}</span>
                            </dd>
                        </div>
                    {/each}
                </dl>
            </div>
        </div>
    </dialog>
{/if}

<style>
    .detail {
        width: min(440px, 100vw - 16px);
        max-width: none;
        max-height: calc(100dvh - 24px);
        margin: auto;
        padding: 0;
        border: 2px solid var(--gz-ochre);
        border-radius: 10px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        overflow: hidden;
    }
    .detail::backdrop {
        background: rgb(10 7 5 / 0.72);
    }
    .sheet {
        display: flex;
        flex-direction: column;
        max-height: calc(100dvh - 28px);
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 12px;
    }
    h2 {
        margin: 0;
        font-size: 22px;
        line-height: 1.1;
        color: var(--gz-ochre);
    }
    .body {
        flex: 1 1 auto;
        min-height: 0;
        padding: 12px 12px 6px;
        overflow-y: auto;
    }
    .art {
        position: relative;
        width: 100%;
        margin: 0 auto;
        border: 2px solid var(--gz-edge);
        border-radius: 8px;
        overflow: hidden;
    }
    .art.tall {
        width: min(100%, 39dvh);
    }
    .art img {
        display: block;
        width: 100%;
        height: auto;
    }
    dl {
        margin: 10px 0 0;
    }
    .row {
        display: grid;
        grid-template-columns: 78px 1fr;
        gap: 10px;
        padding: 6px 2px;
        border-top: 1px solid var(--gz-edge);
        font-size: 14px;
        line-height: 1.35;
    }
    .row:first-child {
        border-top: 0;
    }
    dt {
        color: var(--gz-bone-dim);
    }
    dd {
        margin: 0;
    }
    dd.pieced {
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .pieces {
        display: flex;
        flex-shrink: 0;
        gap: 5px;
    }
    .piece {
        border-radius: 2px;
    }
    .piece.placed {
        opacity: 0.22;
    }
    .row:first-child {
        align-items: center;
    }
</style>
