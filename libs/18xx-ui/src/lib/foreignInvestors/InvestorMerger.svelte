<script lang="ts">
    import type { InvestorMerger as Merger } from '@tabletop/18xx'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import type { MoneyFormat } from '../presentation/money.js'
    import SwitchTrack from '../table/SwitchTrack.svelte'
    import TitlePanel from '../table/TitlePanel.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    /**
     * A foreign investor joining its company, as 1880's (§VII) and 1880 Romania's (§VII.3.7): its
     * owner sends its treasury to the company or takes a fifth, choosing too whether the company's
     * station replaces the investor's when they direct the company; else the company's director
     * then chooses.
     */
    let {
        merger,
        stationChoice,
        mergerReplaces,
        treasury,
        premium,
        ownerShare,
        money,
        companyName,
        stations,
        busy,
        onMerge,
        onReplace
    }: {
        /** The merger its owner settles now. */
        merger?: Merger
        /** The merger whose station the company's director chooses now. */
        stationChoice?: Merger
        mergerReplaces: boolean
        treasury: number
        premium: number
        ownerShare: number
        money: MoneyFormat
        companyName: (companyId: string) => string
        stations: Readonly<Record<string, StationAppearance>>
        busy: boolean
        onMerge: (treasuryTo: 'company' | 'owner', replaceStation: boolean) => void
        onReplace: (replaceStation: boolean) => void
    } = $props()
    const TokenSize = 40
    // Whether the company's station replaces the investor's, for the merger shown: a new merger
    // starts with it on.
    let replaceChoice = $state<{ investorId: string; replace: boolean }>()
    const replace = $derived(
        replaceChoice && replaceChoice.investorId === merger?.investorId
            ? replaceChoice.replace
            : true
    )
</script>

{#snippet joining(investorId: string, companyId: string)}
    <div class="joining" aria-hidden="true">
        <CompanyToken appearance={stations[investorId]} size={TokenSize} />
        <svg class="arrow" viewBox="0 0 24 12"><path d="M2 6h17M14 1.5 19.5 6 14 10.5"></path></svg>
        <CompanyToken appearance={stations[companyId]} size={TokenSize} />
    </div>
{/snippet}

{#if merger}
    {@const { investorId, companyId } = merger}
    <TitlePanel label="Foreign investor joins its company">
        {@render joining(investorId, companyId)}
        <p>
            {companyName(investorId)} has joined {companyName(companyId)}’s network: you take its
            share and a {money(premium)} premium. Where does its treasury go?
        </p>
        {#if mergerReplaces}
            <button
                class="replace-switch"
                role="switch"
                aria-checked={replace}
                disabled={busy}
                onclick={() => (replaceChoice = { investorId, replace: !replace })}
                ><SwitchTrack on={replace} /><span
                    >Replace its token with {companyName(companyId)}’s</span
                ></button
            >
        {/if}
        <div class="choices">
            <button
                class="action-button"
                disabled={busy}
                onclick={() => onMerge('company', replace && mergerReplaces)}
                >{money(treasury)} to {companyName(companyId)}</button
            >
            <button
                class="action-button"
                disabled={busy}
                onclick={() => onMerge('owner', replace && mergerReplaces)}
                >{money(ownerShare)} to you</button
            >
        </div>
    </TitlePanel>
{:else if stationChoice}
    {@const { investorId, companyId } = stationChoice}
    <TitlePanel label="Foreign investor's station">
        {@render joining(investorId, companyId)}
        <p>
            {companyName(investorId)} has joined {companyName(companyId)}’s network and leaves the
            map. Replace its token with {companyName(companyId)}’s?
        </p>
        <div class="choices">
            <button class="action-button" disabled={busy} onclick={() => onReplace(true)}
                >Replace</button
            >
            <button class="action-button" disabled={busy} onclick={() => onReplace(false)}
                >No token</button
            >
        </div>
    </TitlePanel>
{/if}

<style>
    .joining {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 4px;
    }
    .joining :global(svg) {
        display: block;
    }
    .arrow {
        width: 24px;
        height: 12px;
        fill: none;
        stroke: var(--rail-muted, #817261);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .replace-switch {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 12px 4px 6px;
        border: 0;
        border-radius: 999px;
        background: var(--rail-surface, #222c37);
        color: var(--rail-muted, #7f8e9e);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .replace-switch:hover:not(:disabled),
    .replace-switch[aria-checked='true'] {
        color: var(--rail-text, #e3e9ef);
    }
    .replace-switch:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 1px;
    }
    .replace-switch:disabled {
        cursor: default;
        opacity: 0.6;
    }
</style>
