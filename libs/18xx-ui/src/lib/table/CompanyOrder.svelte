<script lang="ts">
    import type { MoneyFormat } from '../presentation/money.js'
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import { tick, type Snippet } from 'svelte'
    import { assertExists } from '@tabletop/common'
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import {
        cashOwnedBy,
        trainsOwnedBy,
        type Company,
        type FinancialState,
        type TrainState,
        type NeutralStations,
        type StationState,
        type Train,
        type TrainDepot,
        isObsoleteTrain,
        oneTrainPerCertificate,
        placeableStations,
        trainCertificateName
    } from '@tabletop/18xx'
    import type { TrainBadgeMark, TrainTokens } from '../session/titlePresentation.js'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import TrainBadge from '../trains/TrainBadge.svelte'
    import { inDepotOrder } from '../trains/trainOrder.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import CompanyOrderOverview from './CompanyOrderOverview.svelte'
    let {
        stationToken,
        money,
        showDetails,
        companies,
        companyName,
        gameState,
        neutral,
        trainDepot,
        trainColors,
        trainTokens,
        trainBadgeMark,
        requiresTrain,
        appearances,
        currentCompanyId,
        restoredSilently = false,
        completedCompanyIds = [],
        companyDetails,
        overview = true,
        overlay = false,
        overflowing = $bindable(false),
        firstVisible = $bindable(-1),
        lastVisible = $bindable(-1)
    }: {
        stationToken: string
        money: MoneyFormat
        showDetails: boolean
        companies: readonly Company[]
        companyName: (companyId: string) => string
        gameState: Pick<FinancialState, 'cash'> & TrainState & StationState
        neutral: NeutralStations
        trainColors: Readonly<Record<string, string>>
        trainDepot: TrainDepot
        trainTokens?: (train: Train) => TrainTokens | undefined
        trainBadgeMark?: (train: Train) => TrainBadgeMark | undefined
        requiresTrain: (companyId: string) => boolean
        appearances: Readonly<Record<string, StationAppearance>>
        currentCompanyId?: string
        /** The displayed state arrived by a silent swap, so the order does not slide. */
        restoredSilently?: boolean
        completedCompanyIds?: readonly string[]
        companyDetails: Snippet<[Company]>
        /** Whether an opened company's card lies over the table, following the mouse from chip to chip. */
        overlay?: boolean
        /** Whether the overflow overview renders here; off when the host shows it elsewhere. */
        overview?: boolean
        overflowing?: boolean
        firstVisible?: number
        lastVisible?: number
    } = $props()
    function companyStart(area: HTMLElement, company: HTMLElement) {
        return company.offsetLeft - area.offsetLeft
    }
    function fullyVisible(area: HTMLElement, company: HTMLElement) {
        const start = companyStart(area, company)
        return (
            start >= area.scrollLeft - 0.5 &&
            start + company.offsetWidth <= area.scrollLeft + area.clientWidth + 0.5
        )
    }
    function trackVisibleCompanies(area: HTMLOListElement) {
        let frame: number | undefined
        function measure() {
            frame = undefined
            overflowing = area.scrollWidth > area.clientWidth + 1
            const visible = [...area.children].flatMap((child, index) =>
                child instanceof HTMLElement && fullyVisible(area, child) ? [index] : []
            )
            firstVisible = visible[0] ?? -1
            lastVisible = visible.at(-1) ?? -1
        }
        function scheduleMeasure() {
            if (frame === undefined) frame = requestAnimationFrame(measure)
        }
        const resize = new ResizeObserver(scheduleMeasure)
        function observeCompanies() {
            resize.disconnect()
            resize.observe(area)
            for (const child of area.children) resize.observe(child)
            scheduleMeasure()
        }
        const companiesChanged = new MutationObserver(observeCompanies)
        companiesChanged.observe(area, { childList: true })
        area.addEventListener('scroll', scheduleMeasure, { passive: true })
        observeCompanies()
        return {
            destroy() {
                resize.disconnect()
                companiesChanged.disconnect()
                area.removeEventListener('scroll', scheduleMeasure)
                if (frame !== undefined) cancelAnimationFrame(frame)
            }
        }
    }
    // Brings the operating company into view at once when it is out of sight. The scroll follows
    // the displayed state, so it is instant rather than motion to order against the chips' slide.
    function revealCurrentCompany(area: HTMLOListElement, initial: string | undefined) {
        let revealed = false
        function reveal(currentCompanyId: string | undefined) {
            const current = [...area.children].find(
                (child) =>
                    child instanceof HTMLElement && child.dataset.companyId === currentCompanyId
            )
            if (current instanceof HTMLElement && !(revealed && fullyVisible(area, current)))
                area.scrollTo({
                    left:
                        companyStart(area, current) -
                        parseFloat(getComputedStyle(area).paddingLeft),
                    behavior: 'instant'
                })
            if (current) revealed = true
        }
        reveal(initial)
        return { update: reveal }
    }
    const detailsId = $props.id()
    let expandedCompanyId = $state<string>()
    let expandedLeft = $state(0)
    let expandedAbove = $state(false)
    let section: HTMLElement | undefined = $state()
    let panel: HTMLElement | undefined = $state()
    const WindowMargin = 8
    /** Opens the panel under its chip, or as near as leaves the whole of it in the window. */
    async function placePanel(pill: HTMLElement) {
        if (!overlay || !section) return
        const strip = section.getBoundingClientRect()
        const chipLeft = pill.getBoundingClientRect().left - strip.left
        expandedAbove = strip.top > window.innerHeight - strip.bottom
        await tick()
        if (!panel) return
        const room = window.innerWidth - WindowMargin - strip.left - panel.offsetWidth
        expandedLeft = Math.max(WindowMargin - strip.left, Math.min(chipLeft, room))
    }
    function hoverCompany(event: PointerEvent & { currentTarget: HTMLElement }, companyId: string) {
        if (!overlay || !expandedCompanyId || event.pointerType !== 'mouse') return
        // A trade being made on the open card keeps that card.
        if (panel?.querySelector(':popover-open')) return
        expandedCompanyId = companyId
        void placePanel(event.currentTarget)
    }
    function closeFromOutside(event: PointerEvent) {
        if (
            overlay &&
            expandedCompanyId &&
            event.target instanceof Node &&
            !section?.contains(event.target)
        )
            expandedCompanyId = undefined
    }
    function closeOnEscape(event: KeyboardEvent) {
        if (!overlay || !expandedCompanyId || event.key !== 'Escape' || event.defaultPrevented)
            return
        if (panel?.querySelector(':popover-open')) return
        if (panel?.contains(document.activeElement))
            document.getElementById(`${detailsId}-${expandedCompanyId}`)?.focus()
        expandedCompanyId = undefined
    }
    const expandedCompany = $derived(companies.find((company) => company.id === expandedCompanyId))
    const entries = $derived(
        companies.map((company) => {
            const appearance = appearances[company.id]
            assertExists(appearance, `Missing company appearance: ${company.id}`)
            return {
                company,
                appearance,
                amount: cashOwnedBy(gameState, { kind: 'company', companyId: company.id }),
                // One badge for each certificate, as 1839's 2×L2+.
                trains: oneTrainPerCertificate(
                    inDepotOrder(
                        trainDepot,
                        trainsOwnedBy(gameState, { kind: 'company', companyId: company.id })
                    ),
                    (definitionId) =>
                        trainDepot.trainDefinition(definitionId).trainsPerCertificate ?? 1
                ).map((train) => ({
                    id: train.id,
                    color: trainColors[train.definitionId],
                    name: trainCertificateName(trainDepot.trainDefinition(train.definitionId)),
                    obsolete: isObsoleteTrain(train),
                    tokens: trainTokens?.(train),
                    mark: trainBadgeMark?.(train)
                })),
                remainingTokens: placeableStations(gameState, neutral, company.id)
            }
        })
    )
</script>

<svelte:window onpointerdown={closeFromOutside} onkeydown={closeOnEscape} />

<section aria-label="Company order" class="company-order" bind:this={section}>
    {#if overview && overflowing}
        <div class="order-heading">
            <CompanyOrderOverview
                {companies}
                {appearances}
                {firstVisible}
                {lastVisible}
                {completedCompanyIds}
                {currentCompanyId}
            />
        </div>
    {/if}
    <ol
        use:trackVisibleCompanies
        use:revealCurrentCompany={currentCompanyId}
        {@attach chainSidewaysScroll}
    >
        {#each entries as { company, appearance, amount, trains, remainingTokens } (company.id)}
            {@const completed = completedCompanyIds.includes(company.id)}
            {@const detailed = showDetails || currentCompanyId === company.id}
            <li
                animate:flip={{
                    duration: restoredSilently || prefersReducedMotion.current ? 0 : 180
                }}
                data-company-id={company.id}
                class:completed
                aria-current={currentCompanyId === company.id ? 'step' : undefined}
                aria-label={`${companyName(company.id)}, cash ${amount === undefined ? 'not applicable' : amount}, trains ${trains.map((train) => (train.obsolete ? `${train.name} obsolete` : train.name)).join(', ') || 'none'}, ${remainingTokens.length} ${stationToken}s remaining${currentCompanyId === company.id ? ', operating' : completed ? ', operated' : ''}`}
                title={companyName(company.id)}
            >
                <button
                    id={`${detailsId}-${company.id}`}
                    class="pill"
                    class:token-only={!detailed}
                    class:current={currentCompanyId === company.id}
                    aria-label={companyName(company.id)}
                    aria-expanded={expandedCompanyId === company.id}
                    aria-controls={`${detailsId}-panel`}
                    onpointerenter={(event) => hoverCompany(event, company.id)}
                    onclick={(event) => {
                        expandedCompanyId =
                            expandedCompanyId === company.id ? undefined : company.id
                        void placePanel(event.currentTarget)
                    }}
                >
                    <span class="pill-token"><CompanyToken {appearance} size={38} /></span>
                    {#if detailed}<div class="details">
                            <div class="summary">
                                <span class="cash"
                                    >{amount === undefined
                                        ? '—'
                                        : amount === 'unlimited'
                                          ? '$∞'
                                          : `${money(amount)}`}</span
                                >
                                <span
                                    class="tokens"
                                    class:empty-tokens={remainingTokens.length === 0}
                                    title={`${remainingTokens.length} ${stationToken}s remaining`}
                                >
                                    <span>{remainingTokens.length}</span>
                                    <CompanyToken {appearance} size={14} />
                                </span>
                            </div>
                            <div class="trains">
                                {#each trains as train (train.id)}
                                    <TrainBadge
                                        name={train.name}
                                        color={train.color}
                                        obsolete={train.obsolete}
                                        tokens={train.tokens}
                                        mark={train.mark}
                                    />
                                {:else}
                                    <span
                                        class="no-trains"
                                        class:train-required={requiresTrain(company.id)}
                                        title={requiresTrain(company.id)
                                            ? 'Must buy a train when operating'
                                            : undefined}>No trains</span
                                    >
                                {/each}
                            </div>
                        </div>{/if}
                </button>
            </li>
        {/each}
    </ol>
    <div
        id={`${detailsId}-panel`}
        class="expanded-panel"
        class:above={expandedAbove}
        bind:this={panel}
        style:--expanded-left={`${expandedLeft}px`}
    >
        {#if expandedCompany}{@render companyDetails(expandedCompany)}{/if}
    </div>
    {#if !companies.length}<span class="empty">No operating companies</span>{/if}
</section>

<style>
    .company-order {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        flex-shrink: 0;
        gap: 5px;
        padding: 8px 0 0;
        background: transparent;
        min-height: 52px;
        min-width: 0;
    }
    .order-heading {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 10px;
        max-width: 100%;
    }
    ol {
        display: flex;
        justify-content: safe center;
        align-items: center;
        gap: 7px;
        box-sizing: border-box;
        width: 100%;
        max-width: 100%;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--rail-muted, #9b8874) transparent;
        list-style: none;
        padding: 4px 8px 10px 4px;
        margin: 0;
    }
    li {
        position: relative;
        flex-shrink: 0;
    }
    .pill {
        position: relative;
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 8px;
        padding: 0 7px 0 0;
        border-radius: 20px 8px 8px 20px;
        border: 1px solid var(--rail-border, #d2c5b7);
        background: var(--rail-surface, #f8f3ec);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .pill:hover {
        background: var(--rail-surface, #fffaf3);
        border-color: var(--rail-border, #ae9983);
    }
    .pill.current {
        zoom: 1.1;
        box-shadow: 0 4px 10px rgb(0 0 0 / 0.6);
    }
    .pill-token {
        display: flex;
        border-radius: 50%;
    }
    .completed .pill-token {
        filter: grayscale(1) brightness(0.75);
    }
    .pill.current .pill-token {
        outline: 2px solid var(--rail-text, #5e4937);
        outline-offset: 1px;
    }
    .pill.token-only {
        padding: 0;
        border-radius: 50%;
        background: transparent;
        border-color: transparent;
    }
    .pill:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: -2px;
    }
    .expanded-panel {
        display: flex;
        justify-content: safe center;
        width: 100%;
        min-width: 0;
    }
    .expanded-panel:empty {
        display: none;
    }
    .details {
        display: flex;
        flex-direction: column;
        gap: 1px;
    }
    .summary {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 16px;
    }
    .tokens,
    .no-trains {
        color: var(--rail-text, #695540);
        font-size: 12px;
        white-space: nowrap;
        line-height: 15px;
    }
    .tokens {
        display: flex;
        align-items: center;
        gap: 3px;
        height: 15px;
        font-size: 13px;
    }
    .train-required {
        color: var(--rail-negative, #b33a32);
    }
    .empty-tokens {
        filter: grayscale(1);
        opacity: 0.45;
    }
    .trains {
        display: flex;
        align-items: center;
        gap: 3px;
        min-height: 16px;
    }
    .cash {
        padding-right: 6px;
        line-height: 15px;
        border-right: 1px solid var(--rail-border, #d2c5b7);
        color: var(--rail-text, #5e4937);
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    .completed {
        opacity: 0.55;
    }
    .empty {
        font-size: 12px;
        color: var(--rail-muted, #a18c75);
    }
</style>
