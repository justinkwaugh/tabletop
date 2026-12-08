<script lang="ts">
    import { BankOfEnglandId1848 } from '@tabletop/1848'
    import { CompanyToken, counted } from '@tabletop/18xx-ui'
    import type { Session1848 } from './session.svelte.js'
    let { session, reveal }: { session: Session1848; reveal: (locationId: string) => void } =
        $props()
    const money = $derived(session.presentation.money)
    const boe = $derived(session.bankOfEngland)
    const stationPlaces = $derived(
        [...new Set(boe.stationLocationIds)].map((locationId) => ({
            locationId,
            name: session.placeName(locationId),
            count: boe.stationLocationIds.filter((id) => id === locationId).length
        }))
    )
    function spaceLabel(space: (typeof boe.track)[number]): string {
        return [
            `${money(space.price)} after ${counted(space.loans, 'loan')}`,
            space.current ? 'the price now' : undefined,
            space.endsGame ? 'lending this loan ends the game' : undefined
        ]
            .filter(Boolean)
            .join(', ')
    }
</script>

<section class="bank" aria-label="Bank of England">
    <header>
        <CompanyToken appearance={session.mapView.stations[BankOfEnglandId1848]} size={22} />
        <h3>Bank of England</h3>
        <span class="figure">Cash {money(boe.cash)}</span>
    </header>

    <div class="track" role="list" aria-label="Loan track">
        {#each boe.track as space (space.loans)}
            <span
                role="listitem"
                class="space"
                class:taken={space.taken && !space.current}
                class:current={space.current}
                class:end={space.endsGame}
                title={spaceLabel(space)}
                aria-label={spaceLabel(space)}
                ><span class="price">{space.price}</span>{#if space.endsGame}<span class="end-mark"
                        >End</span
                    >{/if}</span
            >
        {/each}
    </div>
    <p class="line">
        <strong>{boe.loans}</strong> of {boe.supply} loans lent ·
        {#if boe.loansBeforeEnd}<strong>{boe.loansBeforeEnd}</strong> more end the game{:else}the
            game ends after this set{/if}
    </p>

    <dl>
        <dt>Share price</dt>
        <dd>{money(boe.price)}</dd>
        <dt>Revenue</dt>
        <dd>{money(boe.income)} · {money(boe.perShare)} a share</dd>
        <dt>Lent to</dt>
        <dd class="borrowers">
            {#each boe.borrowers as borrower (borrower.companyId)}<span class="borrower"
                    ><CompanyToken
                        appearance={session.mapView.stations[borrower.companyId]}
                        size={16}
                    />{borrower.loans}</span
                >{:else}<span class="none">No company yet</span>{/each}
        </dd>
        <dt>Stations</dt>
        <dd>
            {#each stationPlaces as place, index (place.locationId)}{#if index}{', '}{/if}<button
                    class="place"
                    title={`Show ${place.name} on the map`}
                    onclick={() => reveal(place.locationId)}>{place.name}</button
                >{#if place.count > 1}&nbsp;×{place.count}{/if}{:else}<span class="none"
                    >From companies in receivership</span
                >{/each}
        </dd>
    </dl>
</section>

<style>
    .bank {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 300px;
        padding: 8px 10px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 4px;
        background: var(--rail-surface, #f6f0e6);
        color: var(--rail-text, #463e35);
        font-size: 12px;
        pointer-events: auto;
    }
    header {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 650;
    }
    .figure {
        margin-left: auto;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
    }
    .track {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 3px;
    }
    .space {
        position: relative;
        display: grid;
        place-items: center;
        height: 26px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 3px;
        background: #ece5d3;
        color: #3a352d;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }
    .space.taken {
        background: #8f8878;
        border-color: #6f695c;
        color: #f4efe2;
    }
    .space.current {
        border: 2px solid #2f2b24;
        font-weight: 700;
    }
    .space.end {
        border-color: #c4473a;
    }
    .end-mark {
        position: absolute;
        top: -7px;
        right: -3px;
        padding: 0 2px;
        border-radius: 2px;
        background: #c4473a;
        color: #fff;
        font-size: 8px;
        font-weight: 700;
        line-height: 11px;
        text-transform: uppercase;
    }
    .line {
        margin: 0;
        color: var(--rail-muted, #817261);
    }
    dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 3px 10px;
        margin: 0;
    }
    dt {
        color: var(--rail-muted, #817261);
    }
    dd {
        margin: 0;
        font-variant-numeric: tabular-nums;
    }
    .borrowers {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
    }
    .borrower {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
    }
    .place {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-decoration: underline dotted;
        text-underline-offset: 2px;
        cursor: pointer;
    }
    .none {
        color: var(--rail-muted, #817261);
    }
</style>
