<script lang="ts">
    import { ms } from '$lib/animators/tempo.js'
    import { fade } from 'svelte/transition'
    import { Popover } from 'flowbite-svelte'
    import { PlayerName } from '@tabletop/frontend-components'
    import HelpGuide from './HelpGuide.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    // Full screen draws a second header in its dialog; each anchors its own guide.
    const uid = $props.id()
    const headerId = `hw-header-${uid}`
    const guideId = `hw-guide-${uid}`

    const currentTurnPlayerId = $derived(session.gameState.turnManager.currentTurn()?.playerId)
    // The turn's colour, and which card it lies on, for the rule under the row.
    const turnColour = $derived(
        session.gameState.result || !currentTurnPlayerId
            ? undefined
            : session.colors.getPlayerBgColorValue(currentTurnPlayerId)
    )
    const turnOnRight = $derived(
        session.gameState.players.findIndex((player) => player.playerId === currentTurnPlayerId) ===
            1
    )
</script>

<div
    id={headerId}
    class:has-turn={turnColour !== undefined}
    style:--turn={turnColour ?? 'transparent'}
    style:--toward={turnOnRight ? 'to left' : 'to right'}
    class="relative mx-2 flex h-[44px] items-center justify-between border-b border-[rgb(236_230_211/0.35)] px-4 tracking-[0.08em] text-(--hw-table-ink) max-sm:h-[30px] max-sm:px-1"
>
    <div class="header-grid grid text-[18px] max-sm:text-[14px]">
        {#if session.isViewingHistory}
            <div in:fade={{ duration: ms(200) }} out:fade={{ duration: ms(120) }}>HISTORY</div>
        {:else if session.gameState.result}
            <div in:fade={{ duration: ms(200) }} out:fade={{ duration: ms(120) }}>END OF GAME</div>
        {:else if !session.isMyTurn}
            <div
                in:fade={{ duration: ms(200) }}
                out:fade={{ duration: ms(120) }}
                class="inline-flex gap-x-1"
            >
                <PlayerName
                    playerId={currentTurnPlayerId}
                    capitalization="uppercase"
                    possessive={true}
                    additionalClasses="tracking-widest"
                />
                <span>TURN</span>
            </div>
        {:else}
            <div in:fade={{ duration: ms(200) }} out:fade={{ duration: ms(120) }}>YOUR TURN</div>
        {/if}
    </div>

    <div class="flex items-center gap-x-2">
        <div class="header-grid grid text-[18px] max-sm:text-[14px]">
            {#if session.hasLocalSelection || session.undoableAction}
                <button type="button" onclick={() => session.undo()} class="header-button"
                    >UNDO</button
                >
            {/if}
        </div>
        <!-- What each colour does, a sacrifice and a catastrophe, as Sol's player aid. -->
        <button
            type="button"
            id={guideId}
            class="guide-button"
            aria-label="How to play"
            title="How to play"
            ><!-- Drawn, not typed, so every font sees the same mark, with no ring round it. -->
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path class="mark" d="M8.9 9.3a3.1 3.1 0 1 1 4.5 2.8c-.9.45-1.4 1.05-1.4 2v.6"
                ></path>
                <circle class="dot" cx="12" cy="17.6" r="1.25"></circle>
            </svg></button
        >
        <Popover
            reference="#{headerId}"
            classes={{ content: 'p-0 rounded-md overflow-hidden dark:border-0' }}
            placement="bottom"
            triggeredBy="#{guideId}"
            trigger="click"
            offset={8}
            arrow={false}><HelpGuide /></Popover
        >
    </div>
</div>

<style>
    /* The rule lit in the turn's colour, brightest under the card the turn lies on. */
    .has-turn {
        border-bottom-color: transparent;
    }
    .has-turn::after {
        content: '';
        position: absolute;
        right: 0;
        bottom: -1px;
        left: 0;
        height: 2px;
        border-radius: 1px;
        background: linear-gradient(
            var(--toward),
            color-mix(in srgb, var(--turn) 70%, white) 0%,
            var(--turn) 30%,
            color-mix(in srgb, var(--turn) 60%, transparent) 55%,
            rgb(236 230 211 / 0.25) 90%
        );
        box-shadow: 0 0 8px 1px color-mix(in srgb, var(--turn) 70%, transparent);
    }

    /* Each status centred in the cell they share, so while one fades into another of a different
       height, a name's chip being taller than the trimmed capitals, neither moves. */
    .header-grid > * {
        grid-area: 1 / 1;
        align-self: center;
    }

    /* The status is all capitals: trimmed to them, its middle is theirs in any font, so the mark
       beside it centres on the letters rather than on the line's room for descenders. */
    .header-grid > * {
        text-box: trim-both cap alphabetic;
    }

    /* The mark alone on the table, its button as big as a ring round it would be. */
    .guide-button {
        display: block;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: transparent;
    }

    .guide-button svg {
        display: block;
    }

    .guide-button .mark {
        fill: none;
        stroke: var(--hw-table-ink);
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .guide-button .dot {
        fill: var(--hw-table-ink);
    }

    .header-button {
        border-radius: 0.5rem;
        padding: 0.25rem 0.5rem;
    }

    @media (hover: hover) {
        .guide-button:hover,
        .header-button:hover {
            background: rgb(236 230 211 / 0.1);
        }
    }

    @media (max-width: 639px) {
        .header-button {
            padding: 0.125rem 0.375rem;
        }
    }
</style>
