<script lang="ts">
    import { onDestroy, type Snippet } from 'svelte'
    import { assert, assertExists } from '@tabletop/common'
    import { createReplayListTrigger, createUndoListTrigger } from '@tabletop/frontend-components'
    import { currentRoundHeading } from './roundHeading.js'
    import { turnCompanyId } from './turnCompany.js'
    import { isHistoryBookkeeping } from './historyNavigation.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import type { TitleActionDescription } from './historyDescription.js'
    import ReplayPopover from './ReplayPopover.svelte'
    import UndoPopover from './UndoPopover.svelte'
    import RestartTurnConfirm from './RestartTurnConfirm.svelte'
    import LayoutHint from './LayoutHint.svelte'
    import DisplaySettings from './DisplaySettings.svelte'
    import { PhoneLayoutQuery } from './displayChoices.js'
    import { MediaQuery } from 'svelte/reactivity'
    let {
        session,
        bordered = true,
        centered = false,
        attention = false,
        layoutSettings,
        describeAction
    }: {
        bordered?: boolean
        centered?: boolean
        attention?: boolean
        layoutSettings?: Snippet
        describeAction?: TitleActionDescription
        session: EighteenXXSessionView
    } = $props()
    // Steps that keep the header on one row: the round's abbreviation, then the
    // turn company's token without its name.
    let compact = $state(false)
    let tokenOnly = $state(false)
    function fitRoundLabel(header: HTMLElement) {
        const phase = header.querySelector<HTMLElement>('.phase')
        const turn = header.querySelector<HTMLElement>('.turn')
        assert(phase && turn, 'Table header requires phase and turn regions')
        const width = (element: Element | null) => element?.getBoundingClientRect().width ?? 0
        const observer = new ResizeObserver(() => {
            const full = phase.querySelector<HTMLElement>('.round-full')
            const short = phase.querySelector<HTMLElement>('.round-short')
            const companyLabel = phase.querySelector<HTMLElement>('.company-label')
            const style = getComputedStyle(header)
            const available =
                header.clientWidth -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight) -
                parseFloat(style.columnGap)
            const roundSaving = full && short ? width(full) - width(short) : 0
            const labelSaving = companyLabel
                ? width(companyLabel) +
                  parseFloat(getComputedStyle(companyLabel.parentElement!).columnGap)
                : 0
            const abbreviated =
                width(phase) + (compact ? 0 : -roundSaving) + (tokenOnly ? labelSaving : 0)
            const turnWidth = (centered ? 2 : 1) * width(turn)
            compact = !!full && !!short && abbreviated + roundSaving + turnWidth > available
            tokenOnly = droppableCompanyLabel && abbreviated + turnWidth > available
        })
        for (const element of [header, phase, turn]) observer.observe(element)
        return { destroy: () => observer.disconnect() }
    }
    const gameState = $derived(session.gameState)
    const titleRounds = $derived(session.presentation.titleRounds)
    const opening = $derived(
        session.presentation.openingRound?.inProgress(gameState)
            ? session.presentation.openingRound
            : undefined
    )
    const auction = $derived(
        Boolean(
            (gameState.openingAuction && !gameState.openingAuction.completed) ||
            (gameState.offerAuction && !gameState.offerAuction.completed) ||
            (gameState.selectionAuction && !gameState.selectionAuction.completed)
        )
    )
    const restart = $derived(session.turnRestart)
    const replayPlan = $derived(session.replayPlan)
    const listPlan = $derived(replayPlan ?? session.redoPlan)
    const undoTargets = $derived(session.undoableTargets)
    const reversalBlocked = $derived(
        session.busy || session.updatingVisibleState || session.isViewingHistory
    )
    const canOpenReplay = $derived(!reversalBlocked && !!replayPlan && replayPlan.runnableCount > 0)
    const canListRedo = $derived(!reversalBlocked && !replayPlan && !!session.redoPlan)
    const headerId = $props.id()
    const undoId = `${headerId}-undo`
    const redoListId = `${headerId}-replay`
    const restartId = `${headerId}-restart`
    let undoButton: HTMLButtonElement | undefined = $state()
    let redoButton: HTMLButtonElement | undefined = $state()

    const undoList = createUndoListTrigger(
        () => session,
        () => reversalBlocked
    )
    const redoTrigger = createReplayListTrigger(
        () => session,
        () => reversalBlocked
    )

    onDestroy(() => {
        undoList.destroy()
        redoTrigger.destroy()
    })
    let restartButton: HTMLButtonElement | undefined = $state()
    let restartOpen = $state(false)
    let displayButton: HTMLButtonElement | undefined = $state()
    let displayOpen = $state(false)
    let displayModalOpen = $state(false)
    const phone = new MediaQuery(PhoneLayoutQuery)
    // Shown only where having seen it can be kept.
    const layoutHintShown = $derived(
        !!layoutSettings &&
            session.preferences.ready &&
            !session.preferences.unavailable &&
            !!session.preferences.storageKey('family') &&
            !session.preferences.values.layoutHintSeen
    )
    function dismissLayoutHint() {
        if (layoutHintShown) session.preferences.set({ layoutHintSeen: true }, 'family')
    }
    function leaveLayoutHint() {
        displayButton?.focus({ preventScroll: true })
        dismissLayoutHint()
    }
    function showLayouts() {
        leaveLayoutHint()
        displayButton?.click()
    }
    const viewedAction = $derived(
        session.isViewingHistory && !session.shownMoveIsOver
            ? session.actions
                  .slice(0, gameState.actionCount)
                  .findLast((action) => !isHistoryBookkeeping(action))
            : undefined
    )
    const turnPlayerIds = $derived(
        viewedAction?.playerId ? [viewedAction.playerId] : gameState.activePlayerIds
    )
    const companyId = $derived(turnCompanyId(gameState, session.presentation, viewedAction))
    const company = $derived(gameState.companies.find((company) => company.id === companyId))
    const companyToken = $derived.by(() => {
        if (!company) return undefined
        const token =
            company.kind === 'private'
                ? session.privateCompanyTokens[company.id]
                : session.mapView.stations[company.id]
        assertExists(token, `The turn header requires a token for ${company.id}`)
        return token
    })
    // A plain colour disc doesn't name its company, so its name stays.
    const droppableCompanyLabel = $derived(!!companyToken && !companyToken.solid)
</script>

{#snippet turnLabel()}
    {#each turnPlayerIds as playerId (playerId)}
        <span class="player-name"
            ><span
                class="player-color"
                style:background={session.playerColorValue(playerId)}
                aria-hidden="true"
            ></span>{session.getPlayerName(playerId)}</span
        >
    {/each}
{/snippet}
<header
    aria-label="Game phase"
    use:fitRoundLabel
    class:compact
    class:centered
    class:borderless={!bordered}
    class:attention
>
    <div class="phase">
        <strong>
            {#if gameState.result}
                Game over
            {:else if opening}
                <span class="round-full" aria-hidden={compact}>{opening.name}</span><span
                    class="round-short"
                    aria-hidden={!compact}>{opening.abbreviation}</span
                >
            {:else if auction}
                <span class="auction-label max-sm:hidden">Opening auction</span><span
                    class="auction-label sm:hidden">Auction</span
                >
            {:else}
                {@const heading = currentRoundHeading(gameState, titleRounds)}
                <span class="round-full" aria-hidden={compact}>{heading.name}</span><span
                    class="round-short"
                    aria-hidden={!compact}>{heading.abbreviation}</span
                >
                {heading.number}
                {#if heading.roundCount}<span class="round-count">(of {heading.roundCount})</span
                    >{/if}
            {/if}
        </strong>
        {#if company && companyToken && gameState.stockRound.completed && !gameState.result}<span
                class="separator"
                aria-hidden="true">/</span
            ><span
                class="company"
                class:token-only={tokenOnly}
                title={session.companyName(company.id)}
                role={tokenOnly ? 'img' : undefined}
                aria-label={tokenOnly ? session.companyName(company.id) : undefined}
                ><CompanyToken appearance={companyToken} size={22} /><span
                    class="company-label"
                    aria-hidden={tokenOnly}
                    ><span class="max-sm:hidden">{session.companyName(company.id)}</span><span
                        class="sm:hidden">{session.companyInitials(company.id)}</span
                    ></span
                ></span
            >{/if}
        {#if centered && turnPlayerIds.length}<span class="separator" aria-hidden="true">/</span
            >{@render turnLabel()}{/if}
    </div>
    <div class="turn">
        {#if restart}
            <button
                class="restart"
                bind:this={restartButton}
                popovertarget={restartId}
                aria-expanded={restartOpen}
                aria-controls={restartId}
                aria-label="Restart turn"
                title="Restart turn"
                disabled={session.busy || session.updatingVisibleState}
                ><svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    ><path d="M4 5v6h6"></path><path d="M4.6 15a8 8 0 1 0 1.9-8.3L4 11"></path></svg
                ><span class="restart-label">Restart turn</span></button
            >
        {/if}
        <button
            class="undo"
            bind:this={undoButton}
            aria-haspopup={undoList.offered ? 'dialog' : undefined}
            aria-expanded={undoList.offered ? undoList.shown : undefined}
            aria-controls={undoList.shown ? undoId : undefined}
            {...undoList.handlers}
            disabled={reversalBlocked || !(session.hasLocalSelection || session.undoableAction)}
            >Undo</button
        >
        <button
            class="redo"
            bind:this={redoButton}
            aria-haspopup={replayPlan || canListRedo ? 'dialog' : undefined}
            aria-expanded={replayPlan || canListRedo ? session.replayListShown : undefined}
            aria-controls={session.replayListShown ? redoListId : undefined}
            {...redoTrigger.handlers}
            disabled={replayPlan ? !canOpenReplay : reversalBlocked || !session.redoableAction}
            >{replayPlan ? 'Replay' : 'Redo'}</button
        >
        <div class="display-control" class:pointed-at={layoutHintShown}>
            <button
                class="display-toggle"
                bind:this={displayButton}
                popovertarget={phone.current ? undefined : `${headerId}-display`}
                onclick={phone.current ? () => (displayModalOpen = true) : dismissLayoutHint}
                aria-haspopup="dialog"
                aria-expanded={displayOpen || displayModalOpen}
                aria-controls={phone.current ? undefined : `${headerId}-display`}
                aria-label="Display"
                title="Display"
            >
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    ><path
                        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
                    ></path><circle cx="12" cy="12" r="3"></circle></svg
                >
            </button>
            {#if layoutHintShown}<LayoutHint
                    onShow={showLayouts}
                    onDismiss={leaveLayoutHint}
                />{/if}
        </div>
    </div>
</header>
<DisplaySettings
    {session}
    id="{headerId}-display"
    anchor={displayButton}
    layout={layoutSettings}
    bind:open={displayOpen}
    bind:modalOpen={displayModalOpen}
/>
{#if undoList.shown}
    <UndoPopover
        {session}
        targets={undoTargets}
        {describeAction}
        id={undoId}
        anchor={undoButton}
        disabled={reversalBlocked}
        onclose={() => undoList.close()}
    />
{/if}
{#if listPlan && session.replayListShown}
    <ReplayPopover
        {session}
        plan={listPlan}
        list={replayPlan ? 'replay' : 'redo'}
        {describeAction}
        id={redoListId}
        anchor={redoButton}
        disabled={reversalBlocked}
        onclose={() => (session.replayListShown = false)}
    />
{/if}
{#if restart}
    <RestartTurnConfirm
        {session}
        {restart}
        id={restartId}
        anchor={restartButton}
        bind:open={restartOpen}
    />
{/if}

<style>
    header {
        min-height: 44px;
        flex-shrink: 0;
        box-sizing: border-box;
        border-bottom: 1px solid var(--rail-pane-border, var(--rail-border, #b8a995));
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 0;
        color: var(--rail-text, #5e4937);
    }
    header.borderless {
        border-bottom: 0;
    }
    header.attention {
        --rail-text: var(--rail-surface-inset, #1b232d);
        --rail-muted: var(--rail-surface-inset, #1b232d);
        --rail-hover: #00000014;
        border-bottom-color: var(--rail-focus, #b8cddd);
        background: var(--rail-focus, #b8cddd);
    }
    header:not(.centered) {
        width: 100%;
        padding-left: 8px;
        flex-wrap: wrap;
        row-gap: 0;
    }
    header:not(.centered) .phase,
    header:not(.centered) .turn {
        max-width: 100%;
        flex-wrap: wrap;
    }
    header:not(.centered) .turn {
        margin-left: auto;
        justify-content: flex-end;
    }
    header:not(.centered) .company {
        min-width: 0;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    header.centered {
        display: grid;
        grid-template-columns: minmax(0, 1fr) max-content minmax(max-content, 1fr);
    }
    .centered .phase {
        grid-column: 2;
    }
    .centered .turn {
        grid-column: 3;
        justify-self: end;
    }
    @media (width < 40rem) {
        header {
            min-height: 36px;
        }
    }
    .phase,
    .turn {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;
        white-space: nowrap;
    }
    strong,
    .company,
    .player-name {
        font-size: 13px;
        font-weight: 650;
    }
    strong {
        position: relative;
        overflow-x: clip;
        white-space: nowrap;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }
    span {
        font-size: 12px;
    }
    .round-full,
    .round-short,
    .auction-label {
        font: inherit;
    }
    .round-count {
        font: inherit;
        text-transform: none;
        letter-spacing: 0.02em;
    }
    .round-short,
    .compact .round-full {
        position: absolute;
        visibility: hidden;
        width: max-content;
    }
    .compact .round-short {
        position: static;
        visibility: visible;
    }
    .separator {
        color: var(--rail-muted, #b9a997);
    }
    .company,
    .player-name {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: inherit;
    }
    .company-label,
    .company-label > span {
        font: inherit;
    }
    .company.token-only {
        position: relative;
        overflow-x: clip;
    }
    .token-only .company-label {
        position: absolute;
        visibility: hidden;
        width: max-content;
    }
    .player-color {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        border-radius: 50%;
    }
    button {
        padding: 7px 8px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        cursor: pointer;
    }
    button:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 2px;
    }
    button:hover:enabled {
        background: var(--rail-hover, #ffffff66);
    }
    button:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .undo,
    .redo {
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }
    .undo {
        padding-right: 5px;
    }
    .redo {
        margin-left: -12px;
        padding-left: 5px;
    }
    .undo[aria-expanded='true'],
    .redo[aria-expanded='true'] {
        background: var(--rail-hover, #ffffff66);
    }
    .restart {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-right: -8px;
    }
    .restart[aria-expanded='true'] {
        background: var(--rail-hover, #ffffff66);
    }
    .restart svg {
        flex-shrink: 0;
    }
    @media (width < 40rem) {
        .restart-label {
            display: none;
        }
    }
    .display-control {
        position: relative;
        display: flex;
        flex-shrink: 0;
        margin-left: -8px;
    }
    .display-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        padding: 6px;
        color: var(--rail-muted, #786550);
    }
    .pointed-at > .display-toggle {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: -2px;
    }
    .display-toggle[aria-expanded='true'] {
        background: var(--rail-hover, #69554016);
        color: var(--rail-text, #443c34);
    }
    @media (width < 40rem) {
        /* Tighter spacing so a phone keeps the header on one row. */
        header {
            gap: 8px;
        }
        .phase {
            gap: 6px;
        }
        .turn {
            gap: 8px;
        }
        strong {
            letter-spacing: 0.02em;
        }
        button {
            padding-inline: 6px;
            letter-spacing: 0.04em;
        }
        .undo {
            padding-right: 4px;
        }
        .redo {
            margin-left: -8px;
            padding-left: 4px;
        }
        .restart {
            margin-right: -6px;
        }
        .display-control {
            margin-left: -6px;
        }
    }
</style>
