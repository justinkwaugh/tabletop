<script lang="ts">
    import { MachineState } from '@tabletop/feudum'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { untrack, type Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { EpochNames } from '$lib/model/tileName.js'
    import BandWaiting from './BandWaiting.svelte'
    import BandWinners from './BandWinners.svelte'
    import { crossesEdge } from '$lib/utils/pointerEdge.js'

    let {
        plate,
        tab,
        plateLeast = 0,
        hold,
        leave
    }: {
        plate?: Snippet<[number]>
        tab?: Snippet
        plateLeast?: number
        hold?: PhoneHold
        leave?: () => void
    } = $props()

    const OwnTurn = 'Your turn'

    /** R-3.1-H1 Hand choice asks every seat at once: no seat is next. */
    const gameSession = getGameSession()

    let choosingHands = $derived(gameSession.gameState.machineState === MachineState.SelectingHands)
    let waitingOn = $derived(gameSession.bandWaiting)
    let winners = $derived(gameSession.endWinners)
    /** R-6.2 */
    let ends = $derived(
        gameSession.gameEnds && !gameSession.isViewingHistory && gameSession.dawnEpoch === undefined
    )
    let inPlay = $derived(gameSession.watchingPanel !== undefined)

    let undoWidth = $state(0)
    let plateWidth = $state(0)
    const lineClasses = $derived(
        hold ? 'h-[28px] text-sm' : 'h-[40px] max-sm:h-[28px] text-lg max-sm:text-sm'
    )
    let measured = $state({ across: Infinity, title: 0 })

    const UndoRoom = { desk: 84, phone: 72 }
    const TightUndoRoom = 76
    let gaps = $derived(leave && !hold ? 8 : 16)
    const ExitRoom = { inset: 40, upright: 48 }
    let exitRoom = $derived(leave ? ExitRoom[hold === 'upright' ? 'upright' : 'inset'] : 0)
    let undoRoom = $derived(UndoRoom.phone + exitRoom)
    let side = $derived(
        Math.max(
            measured.title,
            Math.max(undoWidth, leave ? TightUndoRoom : UndoRoom.desk) + exitRoom
        )
    )
    let sideways = $derived(hold === 'sideways')
    let across = $derived(measured.across)
    let beside = $derived(across - gaps - (hold ? measured.title + undoRoom : side * 2))
    let under = $derived(hold === 'upright' || plateLeast > beside)
    const NamesRoom = 190
    /** R-3.1-H1, R-4.10-H4, R-4.12.3 The steps that may wait on every other seat. */
    const AsksMany: readonly MachineState[] = [
        MachineState.SelectingHands,
        MachineState.Nourishing,
        MachineState.CollectingLandscapes
    ]
    let namesMany = $derived(AsksMany.includes(gameSession.gameState.machineState))
    let aside = $derived(
        ((waitingOn !== undefined && namesMany) || (ends && !hold)) &&
            !under &&
            (measured.across - exitRoom - plateWidth) / 2 < NamesRoom
    )

    const measureBand: Attachment<HTMLElement> = (band) => {
        const title = band.querySelector<HTMLElement>('.title')
        if (!title) {
            return
        }
        const read = () => {
            const { paddingLeft, paddingRight } = getComputedStyle(band)
            const next = {
                across: band.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
                title: title.offsetWidth
            }
            if (next.across !== measured.across || next.title !== measured.title) {
                measured = next
            }
        }
        // The next frame: moving the plate inside the observer's delivery would resize what it
        // watches.
        const observer = new ResizeObserver(() => requestAnimationFrame(read))
        observer.observe(band)
        observer.observe(title)
        untrack(read)
        return () => observer.disconnect()
    }

    const endPointing: Attachment<HTMLElement> = () => () => gameSession.pointAtUndo(false)
</script>

<div
    {@attach measureBand}
    class="header px-4 max-sm:px-1 text-feudum-heading"
    class:with-plate={plate !== undefined}
    class:under
    class:sideways
    class:aside
    class:tabbed={tab !== undefined}
    style:--title="{measured.title}px"
    style:--side={hold ? undefined : `${side}px`}
    style:--undo-room="{undoRoom}px"
    style:--exit-room="{exitRoom}px"
    data-table-header
>
    <div
        class="title grid items-center tracking-wide {lineClasses}"
        style:font-family="var(--feudum-font-title)"
        data-least-title={plate ? OwnTurn : undefined}
    >
        <span class="said">
            {#if gameSession.isViewingHistory}
                History
            {:else if gameSession.dawnEpoch !== undefined}
                Dawn {EpochNames[gameSession.dawnEpoch]}
            {:else if gameSession.gameEnds}
                <!-- The line that names the winners has its own place. -->
            {:else if gameSession.isMyTurn}
                {OwnTurn}
            {:else if waitingOn}
                <!-- The line has its own place, so the plate stands as it does under any title. -->
            {:else if choosingHands}
                Choose hands
            {/if}
        </span>
    </div>
    {#if waitingOn}
        <div
            class="waiting-place tracking-wide {lineClasses}"
            style:font-family="var(--feudum-font-title)"
        >
            <BandWaiting
                on={waitingOn}
                lines={plate && !under ? 2 : 1}
                ring={inPlay}
                low={sideways}
            />
        </div>
    {/if}
    {#if ends}
        <div
            class="waiting-place tracking-wide {lineClasses}"
            style:font-family="var(--feudum-font-title)"
        >
            <BandWinners {winners} lines={plate && !under ? 2 : 1} low={sideways} />
        </div>
    {/if}
    {#if tab}
        <div class="tab-place">{@render tab()}</div>
    {/if}
    {#if plate}
        <div class="plate-place" bind:offsetWidth={plateWidth} data-plate-place>
            {@render plate(under ? across : beside)}
        </div>
    {/if}
    {#if gameSession.hasLocalSelection || gameSession.undoableAction}
        <button
            type="button"
            bind:offsetWidth={undoWidth}
            {@attach gameSession.leavingAnimator.undo}
            {@attach endPointing}
            class="undo bg-feudum-control hover:bg-feudum-control-hover text-feudum-text"
            class:phone={hold !== undefined}
            class:pointed={gameSession.undoPointed}
            onpointerover={(event) => {
                if (event.pointerType === 'mouse' && crossesEdge(event)) {
                    gameSession.pointAtUndo(true)
                }
            }}
            onpointerout={(event) => {
                if (crossesEdge(event)) gameSession.pointAtUndo(false)
            }}
            onfocus={({ currentTarget }) => {
                // A press focuses it too, and leaves what the pointer is on as it was.
                if (currentTarget.matches(':focus-visible')) gameSession.pointAtUndo(true)
            }}
            onblur={() => gameSession.pointAtUndo(false)}
            onclick={() => gameSession.undo()}>Undo</button
        >
    {/if}
    {#if leave}
        <button
            type="button"
            class="exit bg-feudum-control hover:bg-feudum-control-hover text-feudum-text"
            class:inset={hold !== 'upright'}
            aria-label="Exit full screen"
            title="Exit full screen"
            onclick={leave}
        >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">
                <path
                    d="M9 9 4.5 4.5M9 9V5.25M9 9H5.25M15 9l4.5-4.5M15 9h3.75M15 9V5.25M9 15l-4.5 4.5M9 15H5.25M9 15v3.75M15 15l4.5 4.5M15 15h3.75M15 15v3.75"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                ></path>
            </svg>
        </button>
    {/if}
</div>

<style>
    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    .undo {
        align-self: center;
        min-height: 38px;
        padding: 4px 14px;
        border: 2px solid var(--feudum-control-rim);
        border-radius: 12px;
        font-size: 17px;
        line-height: 1.5;
    }

    .undo.phone {
        min-width: 72px;
        min-height: 44px;
        font-size: 16px;
    }

    .exit {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        margin-left: 4px;
        border: 2px solid var(--feudum-control-rim);
        border-radius: 12px;
    }

    .exit.inset {
        margin-right: -8px;
    }

    .header:not(.with-plate) .undo {
        margin-left: auto;
    }

    .undo.pointed {
        outline: 2px solid var(--feudum-pick-core);
        outline-offset: 2px;
    }

    .with-plate {
        display: grid;
        grid-template-columns: minmax(var(--side), 1fr) auto minmax(var(--side), 1fr);
        align-items: start;
    }

    .with-plate .title {
        grid-column: 1;
        grid-row: 1;
        justify-self: start;
    }

    .with-plate:not(.under) .title,
    .with-plate.sideways .title {
        white-space: nowrap;
    }

    .with-plate .plate-place {
        grid-column: 2;
        grid-row: 1;
        display: flex;
        justify-content: center;
        min-width: 0;
        margin-block: 8px;
    }

    .with-plate .undo {
        grid-column: 3;
        grid-row: 1;
        justify-self: end;
        align-self: start;
        margin-top: 4px;
        margin-right: var(--exit-room);
    }

    .with-plate .exit {
        grid-column: 3;
        grid-row: 1;
        justify-self: end;
        align-self: start;
        margin-top: 1px;
    }

    .tab-place {
        display: flex;
        grid-column: 1;
        grid-row: 1;
        align-self: start;
        height: 32px;
        margin: 24px 8px 0 0;
        container: goods-tab / inline-size;
    }

    .with-plate.tabbed:not(.under) .title {
        height: 24px;
    }

    .with-plate.under .tab-place {
        margin: 4px 8px 0 calc(var(--title) + 12px);
    }

    .title[data-least-title]::before {
        content: attr(data-least-title);
        visibility: hidden;
    }

    .title::before,
    .said {
        grid-area: 1 / 1;
        line-height: 1;
    }

    .waiting-place {
        flex: 1 1 0;
        width: 0;
        min-width: 0;
        align-self: start;
    }

    .with-plate .waiting-place {
        grid-column: 1;
        grid-row: 1;
        min-width: calc(100% - 8px);
    }

    .with-plate.sideways {
        grid-template-columns: minmax(auto, 1fr) auto minmax(var(--undo-room), 1fr);
        grid-template-rows: 44px;
    }

    .with-plate.aside {
        grid-template-columns: minmax(0, 1fr) auto auto;
    }

    .aside .undo {
        margin-left: 8px;
    }

    .aside .plate-place {
        --box-right: 0;
        --box-shift: none;
    }

    .with-plate.sideways:not(.under) .plate-place {
        --under-undo: 7px;
    }

    .with-plate.sideways .plate-place {
        align-self: center;
        margin-block: 0;
    }

    .with-plate.sideways :is(.undo, .exit) {
        margin-top: 0;
    }

    .with-plate.under {
        grid-template-columns: 1fr auto;
    }

    .with-plate.under {
        grid-template-rows: 48px auto;
    }

    .with-plate.under.sideways {
        grid-template-rows: 44px auto;
    }

    .with-plate.under :is(.undo, .exit) {
        grid-column: 2;
        margin-top: 1px;
    }

    .with-plate.under .plate-place {
        grid-column: 1 / -1;
        grid-row: 2;
        margin-block: 6px 4px;
    }

    .with-plate.under.sideways :is(.undo, .exit) {
        margin-top: 0;
    }

    .with-plate.under.sideways .plate-place {
        --press-up: -14px;
        --tag-up: 2px;
        --tag-pad: 0;
        --tag-type: 11px;

        margin-block: 0 2px;
    }
</style>
