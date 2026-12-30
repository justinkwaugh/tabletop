<script lang="ts">
    import { listed } from '$lib/words/itemWords.js'
    import { SCENE_NAMES } from '$lib/words/sceneWords.js'
    import { lastTurnWords, promptFor, waitingWords } from '$lib/words/prompts.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { isPlayerCall } from '@tabletop/common'
    import TurnLines from '../history/TurnLines.svelte'
    import Name from '../ui/Name.svelte'
    import Ticket from '../ui/Ticket.svelte'
    import Reel from './Reel.svelte'
    import Remaining from './Remaining.svelte'
    import Steps from './Steps.svelte'
    import Sticks from './Sticks.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const session = getGameSession()

    const actor = $derived(session.gameState.activePlayerIds.at(0))
    const winners = $derived.by(() => {
        const { gameCall, gameState } = session
        if (!gameCall) return gameState.winningPlayerIds
        const winnerId = isPlayerCall(gameCall) ? gameCall.declaredWinnerId : undefined
        return winnerId === undefined ? [] : [winnerId]
    })
    const words = $derived.by(() => {
        if (session.over) {
            const names = winners.map((playerId) => session.getPlayerName(playerId))
            return `${names.length > 0 ? listed(names) : 'Nobody'} won the game.`
        }
        return session.acting ? promptFor(session) : waitingWords(session.gameState)
    })
    const lastTurn = $derived(
        session.over
            ? undefined
            : lastTurnWords(session.gameState, { isBrief: session.layout.compact })
    )
    const told = $derived(session.latestStep.findLast(({ playerId }) => playerId !== undefined))
</script>

<header class="head">
    {#if session.layout.sideways || (session.layout.compact && session.mapFills)}<Steps />{/if}
    {#if !session.layout.sideways}<Sticks upper={session.animator.upperStick} />{/if}
    <div class="slate">
        {#if !session.layout.compact}
            <span class="take"><small>Take</small>{session.take}</span>
            <div class="remaining"><Remaining /></div>
            <Reel />
        {/if}
        <div class="say" class:told={session.isViewingHistory}>
            {#if session.isViewingHistory}
                <span class="whose">History</span>
                <div class="past">
                    {#if told}<Name playerId={told.playerId} />
                        <TurnLines actions={session.latestStep} brief />
                    {:else}The game is about to begin.{/if}
                </div>
            {:else}
                <span class="whose">
                    {#if session.over}End of game
                    {:else if session.acting}{#if session.layout.compact && session.scene && session.me}<b
                                class="scene">{SCENE_NAMES[session.scene]}</b
                            ><Ticket profit={session.me.score} />{:else}Your turn{/if}
                    {:else if actor}<Name playerId={actor} />’s turn{/if}
                    {#if lastTurn}<em>{lastTurn}</em>{/if}
                </span>
                <p class:long={words.length > 64} role="status" aria-live="polite">{words}</p>
            {/if}
        </div>
        {#if !session.isViewingHistory}<UndoRedo />{/if}
        {#if !session.layout.compact}
            <button
                type="button"
                class="cn-key aid"
                aria-haspopup="dialog"
                onclick={() => (session.isAidOpen = true)}>Player aid</button
            >
        {/if}
    </div>
</header>

<style>
    .head {
        position: relative;
        z-index: 2;
        flex: none;
        width: 100%;
        color: var(--cn-light);
        background: var(--cn-film);
    }

    .slate {
        display: flex;
        align-items: stretch;
        height: 72px;
        padding-right: 8px;
        border: 3px solid var(--cn-light);
        border-top-width: 2px;
        border-radius: 0 0 6px 6px;
        background: var(--cn-slate);
    }

    .take {
        display: flex;
        flex: none;
        gap: 8px;
        align-items: center;
        padding: 0 14px;
        border-right: 2px solid var(--cn-light);
        font: 700 29px/1 var(--cn-body);
    }

    .remaining {
        display: grid;
        flex: none;
        padding: 0 14px 0 10px;
        border-right: 2px solid var(--cn-light);
    }

    small {
        font: 600 15px/1 var(--cn-body);
        color: #b9bdb8;
    }

    .say {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 2px;
        justify-content: center;
        min-width: 0;
        height: 100%;
        padding: 2px 12px 3px 16px;
    }

    .slate > :global(.controls),
    .aid {
        align-self: center;
    }

    .whose {
        overflow: hidden;
        font-size: 15px;
        font-weight: 600;
        line-height: 19px;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--cn-gold);
    }

    .whose > :global(.ticket) {
        margin-left: 7px;
        padding-inline: 5px;
        font-weight: 400;
        line-height: 1;
    }

    .scene {
        font: 400 18px/1 var(--cn-title);
        vertical-align: middle;
    }

    em {
        margin-left: 8px;
        font-style: normal;
        color: #ff9b86;
    }

    p {
        margin: 0;
        font-size: 21px;
        font-weight: 600;
        line-height: 23px;
        text-wrap: balance;
    }

    .past {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 8px;
        max-height: 44px;
        overflow: hidden auto;
        font-size: 17px;
        font-weight: 500;
        line-height: 1.2;
        scrollbar-width: none;
    }

    .aid {
        margin-left: 6px;
        border-color: var(--cn-light);
        color: var(--cn-light);
        background: var(--cn-slate-low);
    }

    @media (hover: hover) {
        .aid.aid:hover {
            color: var(--cn-ink);
            background: var(--cn-light);
        }
    }

    @container table (width < 1000px) {
        p {
            font-size: 18px;
            line-height: 20px;
        }

        .take {
            display: none;
        }
    }

    @container table (width < 780px) {
        .slate {
            height: 62px;
            padding-right: 5px;
            border-width: 2px;
        }

        .say {
            gap: 0;
            padding: 0 6px 0 9px;
        }

        .whose {
            font-size: 15px;
            line-height: 20px;
        }

        p {
            font-size: 17px;
            line-height: 17px;
        }

        .long {
            font-size: 15.5px;
            line-height: 16px;
        }

        .past {
            font-size: 16px;
        }
    }
</style>
