<script lang="ts">
    import { cashOwnedBy, getCompany, presidentCertificate, type Company } from '@tabletop/18xx'
    import type { BoundingBox } from '@tabletop/common'
    import {
        currentDepotCertificates,
        marketCertificates,
        type DepotCertificate,
        type PhaseChartDepotState
    } from '../phases/phaseChart.js'
    import PrivateDescription from '../privates/PrivateDescription.svelte'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import CompanyTradePopover from '../stock/CompanyTradePopover.svelte'
    import TrainBadge from '../trains/TrainBadge.svelte'
    import { bankLotGroups } from './bankLots.js'
    import { bankRowOffer, buyable, type BankRow, type BankRowOffer } from './bankPurchases.js'
    import BankPurchasePopover from './BankPurchasePopover.svelte'

    let {
        session,
        depotState,
        companiesToStart
    }: {
        session: EighteenXXSessionView
        depotState: PhaseChartDepotState
        companiesToStart: readonly Company[]
    } = $props()
    const gameState = $derived(session.gameState)
    const { money, trainColors, phaseColors } = $derived(session.presentation)
    const cash = $derived(cashOwnedBy(gameState, { kind: 'bank' }))
    const cashText = $derived(
        gameState.bank.broken ? 'Broken' : typeof cash === 'number' ? money(cash) : undefined
    )
    const loanName = $derived(session.presentation.loanTerms?.name ?? 'Loans')
    const facts = $derived([
        ...(cashText ? [{ label: 'Cash', value: cashText }] : []),
        ...(session.loans.remaining === undefined
            ? []
            : [{ label: `${loanName} left`, value: String(session.loans.remaining) }]),
        ...(session.loans.interestPerLoan
            ? [{ label: 'Interest', value: money(session.loans.interestPerLoan.current) }]
            : [])
    ])
    const trainGroups = $derived(
        [
            {
                heading: session.terms.depot,
                certificates: currentDepotCertificates(depotState),
                discarded: false
            },
            {
                heading: 'Discarded trains',
                certificates: marketCertificates(depotState),
                discarded: true
            }
        ].filter(({ certificates }) => certificates.length)
    )
    const lotGroups = $derived(bankLotGroups(session))
    const sharesHeading = $derived(`${session.poolName(session.presentation.marketPoolId)} shares`)
    const unstarted = $derived(
        companiesToStart.filter(
            ({ id }) =>
                presidentCertificate(gameState, id)?.owner.kind !== 'player' &&
                !lotGroups.some(({ lots }) => lots.some((lot) => lot.id === id))
        )
    )
    function privateCardDescription(lotId: string) {
        return getCompany(gameState, lotId).kind === 'major'
            ? ''
            : session.privates.description(lotId)
    }
    function lotToken(lotId: string) {
        return session.privateCompanyTokens[lotId] ?? session.mapView.stations[lotId]
    }

    type Opening = {
        number: number
        row: BankRow
        key: string
        anchor: BoundingBox
        pointerY: number
    }
    let openings = 0
    let opening = $derived.by((): Opening | undefined => {
        session.updatingVisibleState
        return undefined
    })
    const openOffer = $derived(opening ? bankRowOffer(session, opening.row) : undefined)
    // The popover closes itself on the press, before the click, so the press records which row
    // was open for the click to close it rather than open it again.
    let pressedOpenKey: string | undefined
    function notePress() {
        pressedOpenKey = opening?.key
    }
    function inLotName(row: BankRow, target: EventTarget | null) {
        return row.kind === 'lot' && target instanceof Element && !!target.closest('th')
    }
    function openRow(
        row: BankRow,
        offer: BankRowOffer,
        event: MouseEvent & { currentTarget: HTMLElement }
    ) {
        const target = event.target
        if (target instanceof Element && target.closest('button:not(.row-buy)')) return
        if (inLotName(row, target)) return
        const closing = pressedOpenKey === offer.key
        pressedOpenKey = undefined
        if (closing) {
            opening = undefined
            return
        }
        openings += 1
        opening = {
            number: openings,
            row,
            key: offer.key,
            anchor: event.currentTarget.getBoundingClientRect(),
            pointerY: event.clientY
        }
    }
    function rowPress(row: BankRow, offer: BankRowOffer) {
        return buyable(offer)
            ? {
                  class: 'buyable',
                  onpointerdown: notePress,
                  onclick: (event: MouseEvent & { currentTarget: HTMLElement }) =>
                      openRow(row, offer, event)
              }
            : {}
    }
</script>

{#snippet price(offer: BankRowOffer, text: string)}
    <td class="price" data-description-exclude={buyable(offer) || undefined}
        >{#if buyable(offer)}<button
                class="row-buy"
                aria-label={`Buy ${offer.name}`}
                aria-haspopup="dialog"
                aria-expanded={opening?.key === offer.key}>{text}</button
            >{:else}{text}{/if}</td
    >
{/snippet}

{#snippet trainRow({ definitionIds, remaining }: DepotCertificate, discarded: boolean)}
    {@const faces = definitionIds.map((id) => session.trainDepot.trainDefinition(id))}
    {@const row: BankRow = { kind: 'train', definitionIds, discarded }}
    {@const offer = bankRowOffer(session, row)}
    <tr {...rowPress(row, offer)}>
        <th scope="row"
            ><span class="badges"
                >{#each faces as face (face.id)}<TrainBadge
                        name={face.name}
                        color={trainColors[face.id]}
                    />{/each}</span
            ></th
        >
        <td class="count">{remaining === 'unlimited' ? '∞' : `×${remaining}`}</td>
        {@render price(offer, [...new Set(faces.map(({ price }) => money(price)))].join(' / '))}
    </tr>
{/snippet}

<article aria-label="Bank">
    <header><h3>Bank</h3></header>
    {#if facts.length}
        <div class="stats">
            {#each facts as fact, index (fact.label)}
                {#if index}<span class="stat-divider" aria-hidden="true"></span>{/if}
                <dl>
                    <dt>{fact.label}</dt>
                    <dd class:broken={fact.value === 'Broken'}>{fact.value}</dd>
                </dl>
            {/each}
        </div>
    {/if}
    {#if session.bankShares.length}
        <section>
            <h4>{sharesHeading}</h4>
            <table aria-label={`${sharesHeading} for sale`}>
                <tbody>
                    {#each session.bankShares as lot (lot.companyId)}
                        {@const row: BankRow = { kind: 'share', companyId: lot.companyId }}
                        {@const offer = bankRowOffer(session, row)}
                        <tr {...rowPress(row, offer)}>
                            <th scope="row"
                                ><span class="company"
                                    ><CompanyToken
                                        appearance={session.mapView.stations[lot.companyId]}
                                        size={20}
                                    />{session.companyName(lot.companyId)}</span
                                ></th
                            >
                            <td class="count"
                                >{lot.shares}{#if lot.president}<span
                                        class="president"
                                        title={session.terms.presidentCertificate}
                                        >{session.presidentMark(lot.companyId)}</span
                                    >{/if}</td
                            >
                            {@render price(offer, lot.price === undefined ? '' : money(lot.price))}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </section>
    {/if}
    {#each lotGroups as group (group.heading)}
        <section>
            <h4>{group.heading}</h4>
            <table aria-label={`${group.heading} for sale`}>
                <tbody>
                    {#each group.lots as lot (lot.id)}
                        {@const company = session.privates.companies.find(
                            ({ id }) => id === lot.id
                        )}
                        {@const token = lotToken(lot.id)}
                        {@const description = privateCardDescription(lot.id)}
                        {@const row: BankRow = { kind: 'lot', lotId: lot.id }}
                        {@const offer = bankRowOffer(session, row)}
                        <tr
                            {...rowPress(row, offer)}
                            data-private-description-row
                            class:described={!!description}
                        >
                            <th scope="row"
                                ><span class="company"
                                    >{#if token}<CompanyToken
                                            appearance={token}
                                            size={20}
                                        />{/if}{#if description}<PrivateDescription
                                            {money}
                                            {phaseColors}
                                            tokens={session.privateCardTokens[lot.id]}
                                            color={session.privateCardColor(lot.id)}
                                            imageUrl={session.publishedCardImage(lot.id)}
                                            plate={session.publishedCardPlate(lot.id)}
                                            shortName={session.companyName(lot.id)}
                                            fullName={session.companyFullName(lot.id)}
                                            {description}
                                            income={session.presentation.privatesWithoutIncome
                                                ? undefined
                                                : company?.revenue}
                                        />{:else}{session.companyName(lot.id)}{/if}</span
                                ></th
                            >
                            <td class="count" data-description-exclude={buyable(offer) || undefined}
                                >{#if lot.bid === 'minimum'}min bid{:else if lot.bid}<span
                                        class="bidder"
                                        title={`High bid by ${session.getPlayerName(lot.bid.highBidderId)}`}
                                        ><span
                                            class="dot"
                                            style:background={session.playerColorValue(
                                                lot.bid.highBidderId
                                            )}
                                        ></span>bid</span
                                    >{/if}</td
                            >
                            {@render price(offer, money(lot.price))}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </section>
    {/each}
    {#if session.bankRights.length}
        <section>
            <h4>Rights</h4>
            <table aria-label="Rights for sale">
                <tbody>
                    {#each session.bankRights as right (right.id)}
                        {@const row: BankRow = { kind: 'right', right }}
                        {@const offer = bankRowOffer(session, row)}
                        <tr {...rowPress(row, offer)}>
                            <th scope="row">{right.name}</th>
                            <td class="count">×{right.count}</td>
                            {@render price(offer, money(right.price))}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </section>
    {/if}
    {#each trainGroups as group (group.heading)}
        <section>
            <h4>{group.heading}</h4>
            <table aria-label={`${group.heading}, trains for sale`}>
                <tbody>
                    {#each group.certificates as certificate (certificate.definitionIds[0])}
                        {@render trainRow(certificate, group.discarded)}
                    {/each}
                </tbody>
            </table>
        </section>
    {/each}
    {#if unstarted.length}
        <section>
            <h4>Companies to start</h4>
            <ul aria-label="Companies to start">
                {#each unstarted as company (company.id)}
                    <li title={session.companyFullName(company.id)}>
                        <CompanyToken
                            appearance={session.mapView.stations[company.id]}
                            size={20}
                        />{session.companyInitials(company.id)}
                    </li>
                {/each}
            </ul>
        </section>
    {/if}
</article>
{#if opening && openOffer}
    {#key opening.number}
        {#if openOffer.shareTrades && opening.row.kind === 'share'}
            <CompanyTradePopover
                {session}
                companyId={opening.row.companyId}
                trades={openOffer.shareTrades}
                anchor={opening.anchor}
                pointerY={opening.pointerY}
                onclose={() => (opening = undefined)}
            />
        {:else if openOffer.purchases.length}
            {@const row = opening.row}
            <BankPurchasePopover
                name={openOffer.name}
                purchases={openOffer.purchases}
                {money}
                anchor={opening.anchor}
                pointerY={opening.pointerY}
                onclose={() => (opening = undefined)}
            >
                {#snippet heading()}
                    {#if row.kind === 'lot'}
                        {@const token = lotToken(row.lotId)}
                        {#if token}<CompanyToken appearance={token} size={24} />{/if}
                    {/if}
                    <span>{openOffer.heading}</span>
                {/snippet}
            </BankPurchasePopover>
        {/if}
    {/key}
{/if}

<style>
    article {
        max-width: 340px;
        border: 1px solid var(--rail-border, #d2c5b7);
        border-radius: 8px;
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #514538);
        overflow: hidden;
    }
    header {
        display: flex;
        align-items: center;
        min-height: 37px;
        box-sizing: border-box;
        padding: 4px 10px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
    }
    h3 {
        margin: 0;
        font-size: 15px;
        font-weight: 650;
    }
    .stats {
        display: flex;
        gap: 14px;
        padding: 4px 10px 5px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
        background: var(--rail-surface-inset, #1b232d);
    }
    dl {
        margin: 0;
        white-space: nowrap;
    }
    .stat-divider {
        align-self: center;
        height: 12px;
        border-left: 1px solid var(--rail-border, #e3d9cd);
    }
    dt {
        line-height: 12px;
        font-size: 10px;
        color: var(--rail-muted, #887664);
    }
    dd {
        margin: 0;
        line-height: 16px;
        font-size: 14px;
        font-weight: 650;
        font-variant-numeric: tabular-nums;
    }
    .broken {
        color: var(--rail-negative, #b33a32);
    }
    section {
        padding: 6px 10px;
    }
    section + section {
        border-top: 1px solid var(--rail-border, #e3d9cd);
    }
    h4 {
        margin: 0 0 2px;
        font-size: 10px;
        font-weight: 650;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--rail-muted, #887664);
    }
    table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
    }
    th,
    td {
        height: 24px;
        padding: 0;
        vertical-align: middle;
    }
    th {
        text-align: left;
        font-weight: 500;
    }
    .described,
    .buyable {
        cursor: pointer;
    }
    .buyable:hover {
        background: var(--rail-hover, #0000000d);
    }
    .row-buy {
        padding: 1px 5px;
        border: 1px solid #236147;
        border-radius: 4px;
        background: #287452;
        color: #fff;
        font: inherit;
        font-weight: 650;
        cursor: pointer;
    }
    .row-buy:focus-visible {
        outline: 2px solid var(--rail-focus, #a87948);
        outline-offset: 1px;
    }
    .company,
    .badges,
    .bidder {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .badges {
        gap: 3px;
    }
    .count,
    .price {
        padding-left: 8px;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .count {
        color: var(--rail-muted, #887664);
    }
    .president {
        margin-left: 3px;
        font-weight: 700;
    }
    .price {
        width: 52px;
        font-weight: 650;
    }
    .dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
    }
    .bidder {
        justify-content: flex-end;
        gap: 5px;
    }
    ul {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin: 0;
        padding: 2px 0;
        list-style: none;
        font-size: 12px;
    }
    li {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }
</style>
