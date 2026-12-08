<script lang="ts">
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import CompanyAuctionBid from './CompanyAuctionBid.svelte'
    import CompanyStartChoices from './CompanyStartChoices.svelte'
    import OwnerChoice from './OwnerChoice.svelte'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let {
        session,
        companyId,
        inCard = false
    }: {
        session: EighteenXXSessionView
        companyId: string
        /** Within the company's own card, which names it. */
        inCard?: boolean
    } = $props()

    const starts = $derived(session.cardStarts)
    const kind = $derived(starts.selected(companyId) ? starts.stagedKind : undefined)
    const buyers = $derived(starts.buyers(companyId))
</script>

{#if !inCard || (kind === 'start' && buyers.length > 1)}<div class="heading" class:in-card={inCard}>
        {#if !inCard}<CompanyToken appearance={session.mapView.stations[companyId]} size={24} />
            <strong>{session.companyName(companyId)}</strong>{/if}
        {#if kind === 'start' && buyers.length > 1}<span class="buyers"
                ><OwnerChoice
                    {session}
                    owners={buyers}
                    selected={session.stock.selectedStartCompany?.buyer}
                    label="Start as"
                    disabled={session.busy}
                    onChoose={(buyer) => starts.chooseBuyer(companyId, buyer)}
                /></span
            >{/if}
    </div>{/if}
<div class="body" class:in-card={inCard}>
    {#if kind === 'start'}<CompanyStartChoices {session} disabled={session.busy} />
    {:else if kind === 'auction'}<CompanyAuctionBid {session} named={false} inline={inCard} />{/if}
</div>

<style>
    .heading {
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
    }
    .buyers {
        margin-left: auto;
        padding-left: 12px;
    }
    .body {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 10px;
        text-align: center;
    }
    .body.in-card {
        margin-top: 0;
    }
    .heading.in-card {
        margin-bottom: 8px;
    }
    .heading.in-card .buyers {
        margin: 0 auto;
        padding: 0;
    }
    /* The choices fit the narrow card, two to a row. */
    .in-card :global(.par-choices) {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
        gap: 4px;
    }
    .in-card :global(button.par-choice) {
        padding: 3px 4px;
    }
    .in-card :global(.par-value) {
        font-size: 18px;
        line-height: 20px;
    }
    .in-card :global(.start-size-choices) {
        gap: 4px;
    }
</style>
