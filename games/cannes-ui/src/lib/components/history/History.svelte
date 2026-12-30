<script lang="ts">
    import { fade } from 'svelte/transition'
    import { turnLog } from '$lib/history/turnLog.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Name from '../ui/Name.svelte'
    import DeedView from './DeedView.svelte'

    const session = getGameSession()
    const turns = $derived(turnLog(session.actions, session.gameState.turnManager.turnOrder[0]))
</script>

<!-- Laid out from the bottom, the box opens at the latest turn and stays with it. -->
<div class="history">
    <div>
        {#each turns as { id, playerId, reshuffled, deeds }, index (id)}
            <section>
                {#if reshuffled}<p class="shuffled">The discarded tiles were shuffled</p>{/if}
                <h3><span>{index + 1}</span><Name {playerId} /></h3>
                <ul>
                    {#each deeds as deed, order (order)}<li in:fade={{ duration: 180 }}>
                            <DeedView {deed} />
                        </li>{/each}
                </ul>
            </section>
        {/each}
        {#if session.gameState.result !== undefined}
            <p class="shuffled">
                {#each session.gameState.winningPlayerIds as playerId (playerId)}<Name
                        {playerId}
                    />{/each} won the game
            </p>
        {/if}
    </div>
</div>

<style>
    .history {
        display: flex;
        flex-direction: column-reverse;
        height: 100%;
        min-height: 300px;
        overflow: auto;
        font-size: 16px;
        line-height: 1.3;
        color: var(--cn-light);
        scrollbar-width: thin;
        scrollbar-color: var(--cn-hole) transparent;
    }

    .history > div {
        margin-bottom: auto;
    }

    section {
        padding: 10px 12px 12px;
    }

    section + section {
        padding-top: 20px;
        background: repeating-linear-gradient(
                90deg,
                #0000 0 5px,
                var(--cn-hole) 5px 13px,
                #0000 13px 18px
            )
            0 2px / 100% 7px no-repeat;
    }

    h3 {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 5px;
        font-size: 16px;
    }

    h3 span {
        min-width: 20px;
        font: 400 16px/1 var(--cn-ticket);
        text-align: right;
        color: var(--cn-edge-print);
    }

    ul {
        display: grid;
        gap: 6px;
        margin: 0;
        padding: 0 0 0 28px;
        list-style: none;
    }

    li::first-letter {
        text-transform: uppercase;
    }

    .shuffled {
        margin: 0;
        padding: 9px 12px;
        font-weight: 600;
        text-align: center;
        background: var(--cn-slate);
    }

    section .shuffled {
        margin: -4px -12px 10px;
    }
</style>
