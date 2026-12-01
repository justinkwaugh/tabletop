<script lang="ts">
    import { placeReference } from '@tabletop/18xx'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import PlaceText from '../places/PlaceText.svelte'
    import TitlePanel from '../table/TitlePanel.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    /**
     * A player choosing a foreign investor after the private auction, as 1880's (§VII) and 1880
     * Romania's (§V.2): each investor's token and home, to choose from.
     */
    let {
        investors,
        choices,
        chooserName,
        stations,
        busy,
        onChoose
    }: {
        investors: readonly { id: string; name: string; home: string }[]
        /** The investors the player on turn may choose; none while another player chooses. */
        choices: readonly string[]
        chooserName?: string
        stations: Readonly<Record<string, StationAppearance>>
        busy: boolean
        onChoose: (investorId: string) => void
    } = $props()
    const TokenSize = 44
</script>

<TitlePanel label="Choose a foreign investor">
    {#if choices.length}
        <p>
            Choose a foreign investor, free. It builds a tile a turn and runs the train on sale,
            keeping its income, until it joins your first company’s network.
        </p>
        <ul class="choices" aria-label="Foreign investors">
            {#each choices as investorId (investorId)}
                {@const investor = investors.find((entry) => entry.id === investorId)}
                <li>
                    <button
                        class="investor"
                        disabled={busy}
                        data-investor={investorId}
                        title={`Choose the ${investor?.name}`}
                        aria-label={`Choose the ${investor?.name}`}
                        onclick={() => onChoose(investorId)}
                        ><CompanyToken appearance={stations[investorId]} size={TokenSize} /></button
                    >
                    {#if investor}<span class="home"
                            ><PlaceText text={placeReference(investor.home)} /></span
                        >{/if}
                </li>
            {/each}
        </ul>
    {:else if chooserName}
        <p>{chooserName} is choosing a foreign investor.</p>
    {/if}
</TitlePanel>

<style>
    .choices {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px 16px;
        margin: 4px 0 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: grid;
        justify-items: center;
        gap: 4px;
        min-width: 64px;
    }
    .investor {
        display: block;
        padding: 3px;
        border: 0;
        border-radius: 50%;
        background: none;
        cursor: pointer;
    }
    .investor :global(svg) {
        display: block;
    }
    .investor:hover:not(:disabled),
    .investor:focus-visible {
        outline: 2px solid #bd865e;
        outline-offset: 1px;
    }
    .investor:disabled {
        cursor: default;
        opacity: 0.6;
    }
    .home {
        font-size: 12px;
        white-space: nowrap;
    }
</style>
