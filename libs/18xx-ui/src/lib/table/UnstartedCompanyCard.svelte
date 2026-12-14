<script lang="ts">
    import type { Company } from '@tabletop/18xx'
    import { companyOwnership, hasInvestors } from '../finance/companyOwnership.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import PlaceLink from '../places/PlaceLink.svelte'
    import CompanyMarks from './CompanyMarks.svelte'
    import CompanyOwnershipTable from './CompanyOwnershipTable.svelte'
    import RemainingStationTokens from './RemainingStationTokens.svelte'
    import './cardOpener.css'
    import { assertExists } from '@tabletop/common'
    import { holdFocus } from '@tabletop/frontend-components'
    import { dismissStart } from '../stock/startDismissal.js'
    import CompanyStartContent from '../stock/CompanyStartContent.svelte'
    import { pressesCardItself, showWhole } from './cardPress.js'
    import { sessionStationTokens } from './stationTokens.js'
    import type { UnstartedCompanyHome } from '../session/titlePresentation.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    let {
        session,
        company,
        home,
        wide = false,
        starting,
        withinMap,
        onToggleStart,
        onCloseStart
    }: {
        session: EighteenXXSessionView
        company: Company
        home: UnstartedCompanyHome
        wide?: boolean
        starting: boolean
        withinMap: (node: Node) => boolean
        onToggleStart: () => void
        onCloseStart: () => void
    } = $props()
    const tokenGroups = $derived(sessionStationTokens(session, company.id).groups)
    // Two or more token groups beside the name leave no room for "Not started" beside them too.
    const crowded = $derived(!wide && tokenGroups.length > 1)
    const startKind = $derived(session.cardStarts.kind(company.id))
    const startLabel = $derived(
        (starting ? session.cardStarts.stagedKind : startKind) === 'auction' ? 'Auction' : 'Start'
    )
    const held = $derived(hasInvestors(session.gameState, company.id))
    const marks = $derived(
        session.presentation
            .companyMarks?.(session.gameState, company.id)
            .filter((mark) => mark.compact) ?? []
    )
    function closeFromOutside(controls: HTMLElement) {
        const card = controls.closest('article')
        assertExists(card, 'A start opens within its card')
        return dismissStart(
            controls,
            session.cardStarts,
            (node) => card.contains(node),
            withinMap,
            () => onCloseStart()
        )
    }
    function toggleStartFromCard(event: MouseEvent) {
        if (startKind && pressesCardItself(event)) onToggleStart()
    }
</script>

<!-- The Start button is the keyboard path; a click anywhere else on the card is a shortcut. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<article
    class="unstarted"
    class:wide
    class:crowded
    class:startable={!!startKind}
    class:selected={starting}
    aria-label={`${session.companyFullName(company.id)}, not started`}
    onclick={toggleStartFromCard}
>
    <span class="token-column"
        ><span class="logo"
            ><CompanyToken
                appearance={session.mapView.stations[company.id]}
                size={wide ? 36 : 32}
            /></span
        >{#if !wide && marks.length}<CompanyMarks {marks} placement="under-token" />{/if}</span
    >
    <div class="name-line">
        {@render name()}{#if wide && marks.length}<CompanyMarks
                {marks}
                placement="after-name"
            />{/if}
    </div>
    {#if tokenGroups.length}<div class="tokens">
            <RemainingStationTokens {session} companyId={company.id} vertical={!wide} />
        </div>{/if}
    <p class="status">Not started</p>
    <div class="home-line">
        {#if home === 'chosen'}<p class="home">Home chosen at start</p>
        {:else if home.locationIds.length}<p class="home">
                Home {#each home.locationIds as locationId, index (locationId)}{#if index}{' and '}{/if}<PlaceLink
                        {locationId}
                    />{/each}
            </p>{/if}
        {#if startKind}<button
                type="button"
                class="card-opener start-opener"
                aria-expanded={starting}
                aria-label={`${startLabel} ${session.companyName(company.id)}`}
                onclick={onToggleStart}>{startLabel}</button
            >{/if}
    </div>
    {#if held}<div class="owners">
            <CompanyOwnershipTable
                {session}
                companyId={company.id}
                ownership={companyOwnership(session.gameState, company.id)}
                vertical={!wide}
            />
        </div>{/if}
    {#if starting}<div
            class="card-start"
            data-card-controls
            role="group"
            tabindex="-1"
            aria-label={`${startLabel} ${session.companyName(company.id)}`}
            {@attach showWhole}
            {@attach holdFocus}
            {@attach closeFromOutside}
        >
            <CompanyStartContent {session} companyId={company.id} inCard />
        </div>{/if}
</article>

{#snippet name()}
    <h2 title={session.companyFullName(company.id)}>{session.companyName(company.id)}</h2>
{/snippet}

<style>
    /*
     * Laid out as a started company's card is: the name beside its token, the station tokens at
     * the top right. Unstarted cards are greyed by colour, and only the token images fade, as an
     * opacity on a whole card is drawn offscreen on phones (docs/phone-rendering.md).
     */
    .unstarted {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        column-gap: 9px;
        align-items: start;
        box-sizing: border-box;
        width: 200px;
        max-width: 100%;
        margin: 3px 0 8px;
        padding: 8px 10px;
        border: 1px dashed var(--rail-border, #d2c5b7);
        border-radius: 7px;
        color: var(--rail-muted, #887664);
    }
    .unstarted.wide {
        width: 100%;
        border-radius: 10px;
    }
    .logo,
    .tokens {
        opacity: 0.5;
    }
    .logo {
        display: flex;
    }
    .token-column {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        grid-row: 1 / span 3;
        grid-column: 1;
    }
    .name-line {
        grid-row: 1;
        grid-column: 2;
        min-width: 0;
        font-size: 13px;
        line-height: 1.2;
    }
    .wide h2 {
        display: inline;
    }
    h2 {
        margin: 0;
        font-size: 13px;
        font-weight: 650;
        line-height: 1.2;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .tokens {
        grid-row: 1 / span 2;
        grid-column: 3;
    }
    .crowded .tokens {
        grid-row: 1;
    }
    p {
        margin: 2px 0 0;
        font-size: 11px;
    }
    .status {
        grid-row: 2;
        grid-column: 2;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }
    .crowded .status {
        grid-column: 2 / -1;
    }
    .home-line {
        display: flex;
        align-items: baseline;
        gap: 8px;
        grid-row: 3;
        grid-column: 2 / -1;
    }
    .home {
        font-size: 12px;
    }
    .owners {
        grid-row: 4;
        grid-column: 1 / -1;
        margin: 8px -10px 0;
        padding: 7px 10px 0;
        border-top: 1px solid var(--rail-border, #d2c5b7);
        color: var(--rail-text, #514538);
    }
    .card-start {
        grid-row: 5;
        grid-column: 1 / -1;
        margin: 8px -10px -8px;
        padding: 8px;
        border-top: 1px solid var(--rail-border, #d2c5b7);
        color: var(--rail-text, #514538);
        font-size: 13px;
        cursor: default;
    }
    .card-start :global(p) {
        font-size: 12px;
    }
    .startable {
        cursor: pointer;
    }
    .startable:hover,
    .selected {
        border-color: var(--rail-focus, #a87948);
    }
    .start-opener {
        margin-left: auto;
    }
</style>
