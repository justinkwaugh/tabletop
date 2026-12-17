<script lang="ts">
    import { signedMoney } from '../presentation/money.js'
    import PlaceText from '../places/PlaceText.svelte'
    import FactTrains from '../trains/FactTrains.svelte'
    import type { PlayerCardFormat } from './tabSettings.js'
    import CertificateCount from '../stock/CertificateCount.svelte'
    import './playerTint.css'
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import { companyFocusLocations } from '../maps/companyFocusLocations.js'
    import {
        controllingOwner,
        getCompany,
        isBankrupt,
        playersWithBankruptLast,
        type Owner
    } from '@tabletop/18xx'
    import { auctionLotDetail, auctionLotDetails } from '../auctions/auctionLotDetails.js'
    import { assertExists } from '@tabletop/common'
    import { numberedSharesOwned } from './numberedShares.js'
    import type { NumberedShareNames } from './companyPresentation.js'
    import PrivateDescription from '../privates/PrivateDescription.svelte'
    import PrivateExchangeButton from '../privates/PrivateExchangeButton.svelte'
    import PrivatePowerButton from '../privates/PrivatePowerButton.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import PresidentName from '../finance/PresidentName.svelte'
    import CertificateBadge from '../finance/CertificateBadge.svelte'
    import { multiShareMark } from '../finance/multiShareCertificates.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let {
        session,
        format,
        auctionLotDescription,
        numberedShareNames = {},
        numberedShareLocation,
        onFocusLocation,
        mapFocusExcludedCompanyIds = [],
        onFocusCompany,
        onShowCompanyCard,
        portfolioCompanyIds = [],
        playerIds
    }: {
        session: EighteenXXSessionView
        format: PlayerCardFormat
        auctionLotDescription?: (id: string) => string
        numberedShareNames?: NumberedShareNames
        numberedShareLocation?: (companyId: string, number: number) => string | undefined
        onFocusLocation: (locationId: string) => void
        mapFocusExcludedCompanyIds?: readonly string[]
        onFocusCompany: (companyId: string) => void
        onShowCompanyCard?: (companyId: string) => void
        portfolioCompanyIds?: readonly string[]
        playerIds?: readonly string[]
    } = $props()
    const money = $derived(session.presentation.money)
    const columns = $derived(format === 'columns')
    const compact = $derived(format === 'compact')
    const shortHoldings = $derived(columns || compact)
    const stockRoundActive = $derived(session.gameState.machineState === 'StockRound')
    const passOrderPositions = $derived(session.passing === 'pass-order')
    const biddingPowerShown = $derived(
        !!session.presentation.biddingPowerShown?.(session.gameState)
    )
    const turnOrder = $derived(playersWithBankruptLast(session.gameState))
    const players = $derived([
        ...turnOrder
            .filter((playerId) => !playerIds || playerIds.includes(playerId))
            .map((playerId) => {
                const facts = session.presentation.playerFacts?.(session.gameState, playerId) ?? []
                return {
                    id: `player:${playerId}`,
                    facts: facts.filter((fact) => !fact.below),
                    notes: facts.filter((fact) => fact.below),
                    owner: { kind: 'player', playerId } as const,
                    controller: undefined,
                    bankrupt: isBankrupt(session.gameState, playerId),
                    leftStatus: isBankrupt(session.gameState, playerId)
                        ? (session.presentation.playerLeftStatus?.(session.gameState, playerId) ??
                          'Bankrupt')
                        : undefined,
                    description: undefined,
                    playerId,
                    name: session.getPlayerName(playerId),
                    liquidity: session.playerLiquidity(playerId),
                    reserved: session.reservedCash(playerId),
                    biddingPower: biddingPowerShown
                        ? session.companyAuction.biddingPower(playerId)
                        : undefined,
                    certs: session.noCertificateLimit
                        ? undefined
                        : session.playerCertificates(playerId),
                    ...session.portfolio(
                        { kind: 'player', playerId },
                        !!session.presentation.minorsAsPrivates
                    )
                }
            }),
        ...portfolioCompanyIds.map((companyId) => {
            const controller = controllingOwner(session.gameState, companyId)
            return {
                id: `company:${companyId}`,
                owner: { kind: 'company', companyId } as const,
                playerId: undefined,
                description: session.privates.companies.find((company) => company.id === companyId)
                    ?.description,
                name: session.companyName(companyId),
                controller: controller ? session.getPlayerName(controller.playerId) : undefined,
                bankrupt: false,
                leftStatus: undefined,
                facts: [],
                notes: [],
                liquidity: undefined,
                reserved: 0,
                biddingPower: undefined,
                certs: undefined,
                ...session.portfolio({ kind: 'company', companyId })
            }
        })
    ])
    const auctionActive = $derived(
        (session.offers.model !== undefined && !session.offers.model.auction.completed) ||
            (session.waterfall.model !== undefined && !session.waterfall.model.auction.completed)
    )
    const playerAuctionLots = $derived.by(() => {
        const offers = session.offers.model
        if (offers && !offers.auction.completed)
            return {
                kind: 'offer-pile' as const,
                byPlayer: new Map(
                    offers.auction.piles.map((pile) => [
                        pile.playerId,
                        auctionLotDetails(session, pile.lotIds).map((lot) => ({
                            lot,
                            amount: lot.price
                        }))
                    ])
                )
            }
        if (session.waterfall.remainingLots.length)
            return {
                kind: 'bids' as const,
                byPlayer: new Map(
                    session.gameState.players.flatMap(({ playerId }) => {
                        const bids = session.waterfall.playerBids(playerId)
                        return bids.length
                            ? [
                                  [
                                      playerId,
                                      bids.map(({ lot, amount }) => ({
                                          lot: auctionLotDetail(session, lot),
                                          amount
                                      }))
                                  ] as const
                              ]
                            : []
                    })
                )
            }
        return undefined
    })
    const bidBoxBids = $derived(
        new Map(
            session.bidBoxes.available
                ? session.gameState.players.flatMap(({ playerId }) => {
                      const bids = session.bidBoxes.playerBids(playerId)
                      return bids.length ? [[playerId, bids] as const] : []
                  })
                : []
        )
    )
    // A compact card drops its Privates heading, unless lots the player has not won sit above.
    function listsUnwonLots(playerId: string | undefined) {
        return (
            !!playerId && (bidBoxBids.has(playerId) || !!playerAuctionLots?.byPlayer.has(playerId))
        )
    }
    const focusableCompanyIds = $derived(
        new Set(
            session.gameState.companies
                .filter(
                    (company) =>
                        !mapFocusExcludedCompanyIds.includes(company.id) &&
                        companyFocusLocations(
                            session.stations.displayState,
                            company.id,
                            session.map.homes
                        ).length > 0
                )
                .map((company) => company.id)
        )
    )
    function showHoldingCard(companyId: string) {
        return onShowCompanyCard ? () => onShowCompanyCard(companyId) : undefined
    }
    function companyButton(companyId: string) {
        return onShowCompanyCard
            ? { disabled: false, onclick: undefined }
            : {
                  disabled: !focusableCompanyIds.has(companyId),
                  onclick: () => onFocusCompany(companyId)
              }
    }
    function companyTokenLabel(companyId: string) {
        return `Show ${session.companyName(companyId)} ${onShowCompanyCard ? 'card' : 'network'}`
    }
    function numberedShareButton(locationId: string | undefined) {
        return onShowCompanyCard
            ? { disabled: false, onclick: undefined }
            : {
                  disabled: !locationId,
                  onclick: locationId ? () => onFocusLocation(locationId) : undefined
              }
    }
    function numberedShares(owner: Owner, companyId: string) {
        const names = numberedShareNames[companyId]
        if (!names) return []
        return numberedSharesOwned(session.gameState, owner, companyId).map((number) => {
            const name = names[number]
            assertExists(name, 'Numbered share requires a title-supplied name')
            return { number, name }
        })
    }
    const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
</script>

{#snippet bidAmount(amount: number)}<span class="bid-word">bid</span> {money(amount)}{/snippet}

{#snippet holdings(text: string | undefined)}
    {#if text}<small class="private-holdings">{text}</small>{/if}
{/snippet}

<div class="players" class:two-column-cards={columns} aria-label="Players">
    {#each players as player (player.id)}
        <article
            class:compact
            class:columns
            animate:flip={{
                duration: session.restoredSilently || prefersReducedMotion.current ? 0 : 180
            }}
            aria-label={`${player.name} portfolio`}
            data-player-id={player.playerId}
            class:active={player.playerId !== undefined &&
                session.gameState.activePlayerIds.includes(player.playerId)}
        >
            <header
                class:player-tinted-header={!!player.playerId}
                style:--player-color={player.playerId
                    ? session.playerColorValue(player.playerId)
                    : undefined}
                data-private-description-row={player.description ? true : undefined}
                class:has-description={!!player.description}
            >
                <h3>
                    {#if player.playerId}<span
                            class="player-color"
                            style:background={session.playerColorValue(player.playerId)}
                        ></span>{/if}{#if player.description}<PrivateDescription
                            {money}
                            phaseColors={session.presentation.phaseColors}
                            tokens={player.owner.kind === 'company'
                                ? session.privateCardTokens[player.owner.companyId]
                                : undefined}
                            color={session.privateCardColor(
                                player.owner.kind === 'company' ? player.owner.companyId : undefined
                            )}
                            imageUrl={session.publishedCardImage(
                                player.owner.kind === 'company' ? player.owner.companyId : undefined
                            )}
                            plate={session.publishedCardPlate(
                                player.owner.kind === 'company' ? player.owner.companyId : undefined
                            )}
                            shortName={player.name}
                            fullName={player.owner.kind === 'company'
                                ? session.companyFullName(player.owner.companyId)
                                : player.name}
                            description={player.description}
                        />{:else}<span>{player.name}</span>{/if}
                </h3>
                {#if player.leftStatus}<span class="controller">{player.leftStatus}</span>
                {:else if player.controller}<span class="controller"
                        >Controlled by {player.controller}</span
                    >{/if}
                <div class="header-controls">
                    {#if player.playerId && passOrderPositions}
                        {@const position = stockRoundActive
                            ? session.playerPriorityOrder.indexOf(player.playerId) + 1
                            : turnOrder.indexOf(player.playerId) + 1}
                        {#if !stockRoundActive || session.gameState.stockRound.passedPlayerIds.includes(player.playerId)}
                            <span
                                class="turn-position"
                                aria-label={`${stockRoundActive ? 'Next turn' : 'Turn'} position ${position}`}
                            >
                                {#if stockRoundActive}<small>Next</small>{/if}<b
                                    style:background={session.playerColorValue(player.playerId)}
                                    style:color={session.playerTextColorValue(player.playerId)}
                                    >{position}</b
                                >
                            </span>
                        {/if}
                    {:else if player.playerId === session.playerPriorityOrder[0]}
                        <span class="priority" title="First in priority order">Priority deal</span>
                    {/if}
                </div>
            </header>
            <div class="stats">
                <dl>
                    <dt>Cash</dt>
                    <dd>{money(player.cash)}</dd>
                    {#if player.reserved && !columns}<dd
                            class="reserved"
                            title="The cash the player’s bids hold back"
                        >
                            {money(player.reserved)} reserved
                        </dd>{/if}
                </dl>
                {#if player.reserved && columns}<dl title="The cash the player’s bids hold back">
                        <dt>Reserved</dt>
                        <dd>{money(player.reserved)}</dd>
                    </dl>{/if}
                {#if player.liquidity !== undefined}<span class="stat-divider" aria-hidden="true"
                    ></span>
                    <dl
                        title="Cash plus what selling to the bank would raise at current prices and stock-sale limits. Excludes negotiated private sales and company cash."
                    >
                        <dt>Liquidity</dt>
                        <dd>{money(player.liquidity)}</dd>
                    </dl>{/if}
                <span class="stat-divider" aria-hidden="true"></span>
                <dl>
                    <dt>Shares</dt>
                    <dd>{player.shares}</dd>
                </dl>
                {#if player.certs}<span class="stat-divider" aria-hidden="true"></span>
                    <dl title="Certificates counted toward the title’s certificate limit">
                        <dt>Certs</dt>
                        <dd>
                            <CertificateCount
                                count={player.certs.count}
                                limit={player.certs.limit}
                            />
                        </dd>
                    </dl>{/if}
                <span class="stat-divider" aria-hidden="true"></span>
                <dl>
                    <dt>Net worth</dt>
                    <dd>{money(player.netWorth)}</dd>
                </dl>
                {#each player.facts as fact (fact.label)}
                    <span class="stat-divider" aria-hidden="true"></span>
                    <dl>
                        <dt>{fact.label}</dt>
                        <dd>
                            {#if fact.trains?.length}<FactTrains
                                    {session}
                                    trains={fact.trains}
                                />{:else}<PlaceText text={fact.value} />{/if}
                        </dd>
                    </dl>
                {/each}
            </div>
            {#each player.notes as fact (fact.label)}<p class="fact-note">
                    {fact.label}{#if fact.value}: <PlaceText text={fact.value} />{/if}
                </p>{/each}
            {#if player.biddingPower !== undefined}<p
                    class="bidding-power"
                    title="What this player can put toward a bid for a company"
                >
                    Bidding power <strong>{money(player.biddingPower)}</strong>
                </p>{/if}
            {#if player.playerId && bidBoxBids.has(player.playerId)}
                {@const bids = bidBoxBids.get(player.playerId) ?? []}
                {#if bids.length}
                    <section class="auction-lot pending-bids" aria-label={`${player.name} bids`}>
                        <h4>
                            Bids · {session.bidBoxes.tokensFree(player.playerId)} of
                            {session.bidBoxes.tokens(player.playerId)} tokens free
                        </h4>
                        <table>
                            <tbody>
                                {#each bids as bid (bid.lotId)}
                                    <tr class:outbid={!bid.leading}>
                                        <th scope="row">{session.companyName(bid.lotId)}</th>
                                        <td class="amount"
                                            >{@render bidAmount(bid.amount)}{bid.leading
                                                ? ''
                                                : ' outbid'}</td
                                        >
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    </section>
                {/if}
            {/if}
            {#if player.playerId && playerAuctionLots?.byPlayer.has(player.playerId)}
                {@const list =
                    playerAuctionLots.kind === 'bids'
                        ? { bidding: true, heading: 'Bids · not yet won', label: 'bids' }
                        : { bidding: false, heading: 'Auction lot', label: 'auction lot' }}
                <section
                    class={['auction-lot', list.bidding && 'pending-bids lot-bids']}
                    aria-label={`${player.name} ${list.label}`}
                >
                    <h4>{list.heading}</h4>
                    <table>
                        <tbody>
                            {#each playerAuctionLots.byPlayer.get(player.playerId) ?? [] as { lot, amount } (lot.id)}
                                {@const description =
                                    auctionLotDescription?.(lot.id) ?? lot.company?.description}
                                <tr data-private-description-row>
                                    <th scope="row">
                                        {#if description}<PrivateDescription
                                                {money}
                                                phaseColors={session.presentation.phaseColors}
                                                tokens={lot.cardTokens}
                                                color={session.privateCardColor(lot.id)}
                                                imageUrl={session.publishedCardImage(lot.id)}
                                                plate={session.publishedCardPlate(lot.id)}
                                                shortName={session.lotName(lot)}
                                                fullName={lot.name}
                                                {description}
                                                value={lot.price}
                                                income={session.presentation.privatesWithoutIncome
                                                    ? undefined
                                                    : lot.company?.revenue}
                                            />{:else}{session.lotName(lot)}{/if}
                                    </th>
                                    <td class="amount"
                                        >{#if list.bidding}{@render bidAmount(amount)}{:else}{money(
                                                amount
                                            )}{/if}</td
                                    >
                                </tr>
                            {:else}<tr><td class="empty">None</td></tr>{/each}
                        </tbody>
                    </table>
                </section>
            {/if}
            {#if columns || !auctionActive || player.ownership.length}
                <section class="holdings">
                    {#if !shortHoldings}<h4>Ownership</h4>{/if}
                    {#if player.ownership.length && shortHoldings}
                        <div
                            class="short-ownership"
                            aria-label={`${player.name} company ownership`}
                        >
                            {#each player.ownership.toSorted((a, b) => Number(!!numberedShareNames[a.company.id]) - Number(!!numberedShareNames[b.company.id])) as entry (entry.company.id)}
                                {@const numbered = numberedShares(player.owner, entry.company.id)}
                                {@const mark = multiShareMark(
                                    session.presentation,
                                    session.gameState,
                                    entry.company.id,
                                    player.owner
                                )}
                                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                                <!-- A pointer shortcut: keyboard users open the card from the holding's buttons, whose clicks bubble here. -->
                                <div
                                    class="compact-holding"
                                    class:card-holding={!!onShowCompanyCard}
                                    class:president={entry.president}
                                    onclick={showHoldingCard(entry.company.id)}
                                >
                                    <div class="holding-line">
                                        <button
                                            class="company-focus compact-token"
                                            aria-label={companyTokenLabel(entry.company.id)}
                                            {...companyButton(entry.company.id)}
                                            ><CompanyToken
                                                appearance={session.mapView.stations[
                                                    entry.company.id
                                                ]}
                                                size={columns ? 18 : 22}
                                            /></button
                                        >
                                        <span class="short-company-label">
                                            <button
                                                class="company-focus"
                                                title={session.companyName(entry.company.id)}
                                                {...companyButton(entry.company.id)}
                                                >{session.companyInitials(entry.company.id)}</button
                                            >
                                            {#if entry.president}<span
                                                    class="compact-mark"
                                                    aria-label={session.terms.president}
                                                    >{session.presidentMark(entry.company.id)}</span
                                                >{/if}
                                            {#if mark}<span
                                                    class="compact-mark"
                                                    title={mark.title}
                                                    aria-label={mark.name}>{mark.label}</span
                                                >{/if}
                                        </span>
                                        <span class="holding-amount"
                                            >{#if numbered.length}<span class="compact-numbered"
                                                    >{#each numbered as share, shareIndex (share.number)}{@const locationId =
                                                            numberedShareLocation?.(
                                                                entry.company.id,
                                                                share.number
                                                            )}{#if shareIndex > 0},
                                                        {/if}<button
                                                            class="company-focus"
                                                            title={share.name}
                                                            aria-label={share.name}
                                                            {...numberedShareButton(locationId)}
                                                            >{share.number}</button
                                                        >{/each}</span
                                                >{/if}<span
                                                >{percent.format(entry.percentage)}%</span
                                            ></span
                                        >
                                    </div>
                                </div>
                            {/each}
                        </div>
                    {:else if player.ownership.length}
                        <table class="ownership" aria-label={`${player.name} company ownership`}>
                            {#each player.ownership.toSorted((a, b) => Number(!!numberedShareNames[a.company.id]) - Number(!!numberedShareNames[b.company.id])) as entry (entry.company.id)}
                                {@const mark = multiShareMark(
                                    session.presentation,
                                    session.gameState,
                                    entry.company.id,
                                    player.owner
                                )}
                                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                                <!-- A pointer shortcut: keyboard users open the card from the holding's buttons, whose clicks bubble here. -->
                                <tbody
                                    class:card-holding={!!onShowCompanyCard}
                                    onclick={showHoldingCard(entry.company.id)}
                                >
                                    <tr
                                        class:has-numbered-shares={!!numberedShareNames[
                                            entry.company.id
                                        ]}
                                        class:president={entry.president}
                                        title={entry.president
                                            ? session.terms.president
                                            : undefined}
                                    >
                                        <td class="token"
                                            ><button
                                                class="company-focus"
                                                aria-label={companyTokenLabel(entry.company.id)}
                                                {...companyButton(entry.company.id)}
                                                ><CompanyToken
                                                    appearance={session.mapView.stations[
                                                        entry.company.id
                                                    ]}
                                                    size={22}
                                                /></button
                                            ></td
                                        >
                                        <th scope="row"
                                            ><button
                                                class="company-focus"
                                                {...companyButton(entry.company.id)}
                                                ><PresidentName
                                                    name={session.companyName(entry.company.id)}
                                                    president={entry.president}
                                                    label={session.presidentMark(entry.company.id)}
                                                    title={session.terms.president}
                                                />{#if mark}<CertificateBadge
                                                        label={mark.label}
                                                        title={mark.title}
                                                    />{/if}</button
                                            ></th
                                        >
                                        <td class="amount">{percent.format(entry.percentage)}%</td>
                                    </tr>
                                    {#each numberedShares(player.owner, entry.company.id) as share (share.number)}
                                        {@const locationId = numberedShareLocation?.(
                                            entry.company.id,
                                            share.number
                                        )}
                                        <tr class="numbered-share">
                                            <td></td>
                                            <td colspan="2">
                                                {#if locationId}<button
                                                        class="company-focus"
                                                        {...numberedShareButton(locationId)}
                                                        ><span class="share-number"
                                                            >{share.number}</span
                                                        >
                                                        - {share.name}</button
                                                    >{:else}<span class="share-number"
                                                        >{share.number}</span
                                                    >
                                                    - {share.name}{/if}
                                            </td>
                                        </tr>
                                    {/each}
                                </tbody>
                            {/each}
                        </table>
                    {:else}<p class="empty">{shortHoldings ? 'No shares' : 'None'}</p>{/if}
                </section>
            {/if}
            {#if player.privates.length}<section class="privates">
                    {#if !compact}<div
                            class={[
                                'private-head',
                                session.presentation.privatesWithoutValue && 'no-value'
                            ]}
                        >
                            <h4>Privates</h4>
                            <span title="Income per operating round">Income</span
                            >{#if !session.presentation.privatesWithoutValue}<span>Value</span>{/if}
                        </div>{:else if listsUnwonLots(player.playerId)}<h4>Privates</h4>{/if}
                    <table aria-label={`${player.name} private companies`}>
                        <tbody>
                            {#each player.privates as entry (entry.company.id)}
                                <tr data-private-description-row>
                                    <th scope="row"
                                        ><PrivateDescription
                                            {money}
                                            phaseColors={session.presentation.phaseColors}
                                            tokens={session.privateCardTokens[entry.company.id]}
                                            color={session.privateCardColor(entry.company.id)}
                                            imageUrl={session.publishedCardImage(entry.company.id)}
                                            plate={session.publishedCardPlate(entry.company.id)}
                                            shortName={session.companyName(entry.company.id)}
                                            fullName={session.companyFullName(entry.company.id)}
                                            value={entry.value}
                                            income={entry.income}
                                            description={session.privates.companies.find(
                                                (company) => company.id === entry.company.id
                                            )?.description ?? ''}
                                        />{#if player.draftedCompanyIds.includes(entry.company.id)}<span
                                                class="drafted">Drafted</span
                                            >{/if}{#each session.privates.allExchangeOptions.filter((option) => option.playerId === player.playerId && option.privateCompanyId === entry.company.id) as option (option.certificateId)}<span
                                                class="private-power"
                                                ><PrivateExchangeButton {session} {option} /></span
                                            >{/each}{#each session.privateActions
                                            .powersFor(entry.company.id)
                                            .filter((power) => power.playerId === player.playerId) as power (`${power.privateCompanyId}:${'label' in power ? power.label : (power.option?.id ?? '')}`)}<span
                                                class="private-power"
                                                ><PrivatePowerButton
                                                    {session}
                                                    {power}
                                                    label={'label' in power
                                                        ? undefined
                                                        : power.option?.label}
                                                /></span
                                            >{/each}{@render holdings(
                                            session.presentation.privateHoldings?.(
                                                session.gameState,
                                                entry.company.id
                                            )
                                        )}</th
                                    >
                                    <td class="amount"
                                        >{#if entry.income !== 0}{signedMoney(
                                                money,
                                                entry.income
                                            )}{#if compact}<small class="income-period"
                                                    >{' / OR'}</small
                                                >{/if}{/if}</td
                                    >
                                    {#if !session.presentation.privatesWithoutValue}<td
                                            class="amount">{money(entry.value)}</td
                                        >{/if}
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </section>{/if}
        </article>
    {/each}
</div>

<style>
    /* A line under the cash, the card's first column, that runs on to the right rather than
       widening its column. */
    .stats dd.reserved {
        display: flex;
        justify-content: flex-start;
        width: 0;
        min-width: 100%;
        line-height: 12px;
        font-size: 10px;
        font-weight: 500;
        color: var(--rail-muted, #887664);
        white-space: nowrap;
    }
    .header-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
    }
    .short-ownership {
        position: relative;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px 16px;
        font-size: 12px;
    }
    .short-ownership::after {
        content: '';
        position: absolute;
        top: 2px;
        bottom: 2px;
        left: 50%;
        border-left: 1px solid var(--rail-border, #d9cebf);
        pointer-events: none;
    }
    .holding-line {
        display: flex;
        align-items: center;
        gap: 3px;
    }
    .holding-amount {
        display: inline-flex;
        flex: 1;
        align-items: center;
        justify-content: flex-end;
        gap: 3px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    .compact-holding.president .holding-line {
        font-weight: 700;
    }
    .short-company-label {
        display: inline-flex;
        align-items: flex-start;
        gap: 1px;
    }
    .short-company-label > button,
    .compact-mark {
        text-box: trim-both cap alphabetic;
    }
    .compact-mark {
        color: var(--rail-muted, #a79888);
        font-size: 9px;
        font-weight: 700;
        line-height: 1;
    }
    .compact-token {
        display: flex;
        flex-shrink: 0;
    }
    .compact-numbered {
        flex: 1;
        text-align: center;
        color: inherit;
        font-size: inherit;
        white-space: nowrap;
    }
    .compact section {
        padding-block: 5px;
    }

    .players {
        display: grid;
        gap: 6px;
        padding: 0 0 6px;
    }
    @container player-pane (min-width: 660px) and (aspect-ratio > 1/1) {
        .players {
            grid-auto-flow: column;
            grid-auto-columns: 310px;
            align-items: start;
            justify-content: start;
        }
        .players.two-column-cards {
            grid-auto-columns: 260px;
        }
    }
    /* Facts down the left and holdings down the right; anything else runs the card's width below. */
    .columns {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        grid-auto-rows: max-content;
    }
    .columns > :global(*) {
        grid-column: 1 / -1;
    }
    .columns > header {
        grid-row: 1;
    }
    .columns > .stats {
        grid-row: 2;
        grid-column: 1;
        display: grid;
        align-content: start;
        padding: 5px 10px 6px;
        border-bottom: 0;
    }
    .columns > .holdings {
        grid-row: 2;
        grid-column: 2;
        padding: 5px 10px 6px;
        border-left: 1px solid var(--rail-border, #e3d9cd);
    }
    .columns > .holdings:has(> .empty) {
        display: grid;
        place-items: center;
    }
    .columns .stat-divider {
        display: none;
    }
    .columns .stats > dl {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
    }
    .columns dt,
    .columns dd {
        line-height: 20px;
        font-size: 12px;
    }
    .columns .short-ownership {
        grid-template-columns: minmax(0, 1fr);
        gap: 0;
    }
    .columns .short-ownership::after {
        content: none;
    }
    .columns .holding-line {
        min-height: 20px;
        gap: 5px;
    }
    .columns > .privates,
    .columns > .fact-note,
    .columns > .bidding-power,
    .columns > .auction-lot {
        border-top: 1px solid var(--rail-border, #e3d9cd);
    }
    .columns > .bidding-power {
        border-bottom: 0;
    }
    article {
        min-width: 0;
        border: 1px solid var(--rail-border, #d2c5b7);
        border-radius: 8px;
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #514538);
        overflow: hidden;
    }
    article.active {
        border-color: var(--rail-focus, #796047);
        box-shadow: inset 0 0 0 1px var(--rail-shadow, #796047);
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 37px;
        box-sizing: border-box;
        padding: 4px 10px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
    }
    header.has-description {
        cursor: pointer;
    }
    h3 {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 0;
        font-size: 15px;
        font-weight: 650;
    }
    .player-color {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        border-radius: 50%;
    }
    /* The header's own ink, dimmed, so it reads on any player's colour. */
    .controller {
        color: inherit;
        opacity: 0.75;
        font-size: 10px;
    }
    .drafted {
        margin-left: 6px;
        color: var(--rail-muted, #887664);
        font-size: 10px;
        font-weight: 400;
    }
    .turn-position {
        display: flex;
        align-items: baseline;
        gap: 5px;
        margin-left: auto;
        color: var(--rail-text, #695543);
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .turn-position small {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }
    .turn-position b {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 26px;
        padding-inline: 4px;
        box-sizing: border-box;
        border-radius: 5px;
        color: #fff;
        font-size: 20px;
        font-weight: 650;
        line-height: 1;
    }
    .priority {
        border: 1px solid var(--rail-border, #c8b08b);
        border-radius: 4px;
        background: var(--rail-surface-raised, #efe4cf);
        color: var(--rail-text, #796047);
        padding: 2px 5px;
        font-size: 10px;
        white-space: nowrap;
    }
    .columns > .fact-note + .fact-note {
        border-top: 0;
    }
    .fact-note,
    .bidding-power {
        margin: 0;
        padding: 4px 10px 5px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
        background: var(--rail-surface-inset, #1b232d);
        color: var(--rail-muted, #887664);
        font-size: 12px;
        text-align: center;
    }
    .fact-note {
        color: var(--rail-warning, light-dark(#8a5a00, #f0b453));
        font-weight: 600;
        text-wrap: balance;
    }
    .bidding-power strong {
        color: var(--rail-text, #302c27);
        font-weight: 650;
    }
    .stats {
        display: flex;
        margin: 0;
        padding: 4px 10px 5px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
        background: var(--rail-surface-inset, #1b232d);
    }
    .stats > dl {
        margin: 0;
        text-align: center;
        white-space: nowrap;
    }
    .stat-divider {
        display: flex;
        flex: 1;
        min-width: 8px;
        align-items: center;
        justify-content: center;
    }
    .stat-divider::before {
        content: '';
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
    section {
        padding: 5px 10px;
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
    th {
        text-align: left;
        font-weight: 500;
    }
    th,
    td {
        padding: 1px 0;
        vertical-align: middle;
    }
    .company-focus {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .company-focus:disabled {
        cursor: default;
    }
    .card-holding {
        cursor: pointer;
    }
    .company-focus:focus-visible {
        outline: 1px solid var(--rail-focus, #796047);
        outline-offset: 2px;
        border-radius: 2px;
    }
    .token .company-focus {
        display: block;
    }
    .token {
        width: 28px;
    }
    .token :global(svg) {
        display: block;
    }
    .amount {
        padding-left: 6px;
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .has-numbered-shares > th,
    .has-numbered-shares > td {
        padding-bottom: 0;
    }
    .numbered-share td {
        padding-top: 0;
        padding-bottom: 0;
        line-height: 1.2;
        font-size: 12px;
        color: var(--rail-text, #786550);
    }
    .share-number {
        font-variant-numeric: tabular-nums;
    }
    .ownership .amount {
        width: 42px;
    }
    .president th,
    .president .amount {
        font-weight: 700;
    }
    .auction-lot tr.outbid {
        color: var(--rail-muted, #887664);
    }
    .auction-lot:not(.pending-bids) + section,
    .privates {
        border-top: 1px solid var(--rail-border, #e3d9cd);
    }
    /* Bids are not holdings: a band of their own sets them apart from what the player owns. The
       raised shade differs from the card in every palette, where the inset one can vanish. */
    .pending-bids {
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
        background: var(--rail-surface-raised, #2b3744);
    }
    .pending-bids:last-child {
        border-bottom: 0;
    }
    .pending-bids + .privates {
        border-top: 0;
    }
    /* Bid boxes dim only outbid rows, so their names keep full strength. */
    .lot-bids th {
        color: var(--rail-muted, #887664);
    }
    .bid-word {
        font-size: 10px;
        color: var(--rail-muted, #887664);
    }
    .income-period {
        font-size: 10px;
        color: var(--rail-muted, #887664);
        white-space: nowrap;
    }
    .private-head {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 46px 52px;
        gap: 0;
        align-items: baseline;
    }
    .private-head.no-value {
        grid-template-columns: minmax(0, 1fr) 46px;
    }
    .private-head span {
        justify-self: end;
        white-space: nowrap;
        text-align: right;
        color: var(--rail-muted, #887664);
        font-size: 10px;
    }
    .privates th,
    .privates td {
        padding-top: 1px;
        padding-bottom: 1px;
        line-height: 1.3;
    }
    .privates tr {
        cursor: pointer;
    }
    .private-holdings {
        display: block;
        color: var(--rail-muted, #817565);
        font-size: 11px;
        font-weight: 400;
        line-height: 14px;
    }
    .private-power {
        margin-left: 6px;
        white-space: nowrap;
    }
    .privates td {
        width: 46px;
    }
    .privates td:last-child {
        width: 52px;
    }
    .empty {
        margin: 0;
        color: var(--rail-muted, #938371);
        font-size: 12px;
    }
</style>
