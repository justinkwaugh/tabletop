<script lang="ts">
    import type { Snippet } from 'svelte'
    import { controllingOwner, presides, sameOwner, type Owner } from '@tabletop/18xx'
    import {
        type CompanyOwnership,
        holdsReceiverPresidentCertificate,
        isInvestor
    } from '../finance/companyOwnership.js'
    import PresidentName from '../finance/PresidentName.svelte'
    import CertificateBadge from '../finance/CertificateBadge.svelte'
    import { multiShareMark } from '../finance/multiShareCertificates.js'
    import { shareSourceName } from '../stock/purchaseSources.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    let {
        session,
        companyId,
        ownership,
        sellers = [],
        vertical,
        purchaseSources,
        canPurchase
    }: {
        session: EighteenXXSessionView
        companyId: string
        ownership: readonly CompanyOwnership[]
        sellers?: readonly Owner[]
        vertical: boolean
        purchaseSources?: Snippet<[CompanyOwnership]>
        canPurchase?: (entry: CompanyOwnership) => boolean
    } = $props()
    const gameState = $derived(session.gameState)
    function investorTint(investor: Owner) {
        if (!isInvestor(investor, companyId)) return undefined
        const playerId =
            investor.kind === 'player'
                ? investor.playerId
                : investor.kind === 'company'
                  ? controllingOwner(gameState, investor.companyId)?.playerId
                  : undefined
        return playerId ? session.playerColorValue(playerId) : undefined
    }
    const sharePoolsStart = $derived(
        ownership.findIndex((entry) => !isInvestor(entry.owner, companyId))
    )
    const numberedShares = $derived(ownership.some((row) => row.certificateNumbers.length))
</script>

{#snippet multiShareBadge(entry: CompanyOwnership)}
    {@const mark = multiShareMark(
        session.presentation,
        gameState,
        companyId,
        entry.owner,
        entry.poolId
    )}
    {#if mark}<CertificateBadge label={mark.label} title={mark.title} />{/if}
{/snippet}

<table class:vertical aria-label={`${session.companyName(companyId)} share ownership`}>
    <tbody>
        {#each ownership as entry, index (index)}
            {@const tint = investorTint(entry.owner)}
            {@const presidency =
                entry.poolId &&
                holdsReceiverPresidentCertificate(gameState, companyId, entry.poolId)
                    ? `Holds the ${session.terms.presidentWord}’s certificate`
                    : presides(gameState, companyId, entry.owner)
                      ? session.terms.president
                      : undefined}
            <tr
                class:pool-divider={index > 0 && index === sharePoolsStart}
                class:president={!!presidency}
                class:sold={sellers.some((seller) => sameOwner(seller, entry.owner))}
                class:investor-owner={isInvestor(entry.owner, companyId)}
                class:player-tinted-row={!!tint}
                style:--player-color={tint}
            >
                {#if purchaseSources && canPurchase?.(entry)}
                    <td class="purchase-cell" colspan={numberedShares ? 3 : 2}
                        >{@render purchaseSources(entry)}</td
                    >
                {:else}
                    <th scope="row" title={presidency}
                        ><PresidentName
                            name={shareSourceName({ ...entry, companyId }, session)}
                            president={!!presidency}
                            label={session.presidentMark(companyId)}
                            title={session.terms.president}
                        />{@render multiShareBadge(entry)}</th
                    >
                    {#if numberedShares}<td class="certificate-numbers" title="Certificate numbers"
                            >{#if entry.certificateNumbers.length}#{entry.certificateNumbers.join(
                                    ', '
                                )}{/if}</td
                        >{/if}
                    <td title="Shares">{entry.shares || '—'}</td>
                {/if}
            </tr>
        {/each}
    </tbody>
</table>

<style>
    .vertical tr > th,
    .vertical tr > td {
        padding-top: 0;
        padding-bottom: 0;
        line-height: 17px;
    }
    .vertical tr.investor-owner:has(+ .pool-divider) > th,
    .vertical tr.investor-owner:has(+ .pool-divider) > td {
        border-bottom: 6px solid transparent;
    }
    td.purchase-cell {
        padding: 0;
    }
    .vertical tr.pool-divider > th,
    .vertical tr.pool-divider > td {
        padding-top: 6px;
    }
    tr.sold {
        color: var(--rail-negative, #b33a32);
    }
    tr.player-tinted-row > th,
    tr.player-tinted-row > td {
        background: color-mix(
            in srgb,
            var(--player-color) var(--player-tint, 15%),
            var(--rail-surface, #222c37)
        );
    }
    .president > th,
    .president > td {
        font-weight: 700;
    }
    .pool-divider > th,
    .pool-divider > td {
        border-top: 1px solid var(--rail-border, #e3d9cd);
        padding-top: 6px;
    }
    tr:has(+ .pool-divider) > th,
    tr:has(+ .pool-divider) > td {
        border-bottom: 6px solid transparent;
        background-clip: padding-box;
    }
    table {
        width: calc(100% + 20px);
        margin-inline: -10px;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 12px;
    }
    th,
    td {
        padding: 2px 0;
        text-align: right;
        font-variant-numeric: tabular-nums;
    }
    tr > :first-child {
        padding-left: 10px;
    }
    tr > :last-child {
        padding-right: 10px;
    }
    th:first-child {
        text-align: left;
    }
    th {
        font-weight: 500;
    }
    td {
        padding-left: 12px;
    }
    /* Dimmed from the row's own colour so sold and tinted rows keep their tone. */
    td.certificate-numbers {
        color: color-mix(in srgb, currentColor 65%, transparent);
    }
</style>
