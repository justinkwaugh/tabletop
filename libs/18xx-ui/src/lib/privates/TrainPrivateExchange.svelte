<script lang="ts">
    import type { Train } from '@tabletop/18xx'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import TitlePanel from '../table/TitlePanel.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import TrainBadge from '../trains/TrainBadge.svelte'
    /**
     * A private's forced exchange for a train, as 1880's Rocket of China for the second 4-train
     * (§VI) and 1880 Romania's Electroputere for a 3+3-train (§II.3.1): its owner chooses the
     * company, and where the exchange must make room, the train it gives up.
     */
    let {
        privateName,
        trainName,
        explanation,
        companyIds,
        makesRoom,
        discards,
        companyName,
        stations,
        trainColors,
        busy,
        onExchange
    }: {
        privateName: string
        trainName: string
        /** What forces the exchange and what the owner chooses, as the title's rules put it. */
        explanation: string
        companyIds: readonly string[]
        makesRoom: boolean
        discards: (companyId: string) => readonly Train[]
        companyName: (companyId: string) => string
        stations: Readonly<Record<string, StationAppearance>>
        trainColors: Readonly<Record<string, string>>
        busy: boolean
        onExchange: (companyId: string, discardTrainId?: string) => void
    } = $props()
    const TokenSize = 40
</script>

<TitlePanel label={`Exchange ${privateName}`}>
    <p>{explanation}</p>
    {#if makesRoom}
        {#each companyIds as companyId (companyId)}
            {@const name = companyName(companyId)}
            <div class="discards" role="group" aria-label={name}>
                <span class="token" title={name}
                    ><CompanyToken appearance={stations[companyId]} size={TokenSize} /></span
                >
                <!-- One choice for each kind of train: trains of a kind are alike. -->
                {#each discards(companyId).filter((train, index, trains) => trains.findIndex((other) => other.definitionId === train.definitionId) === index) as train (train.id)}
                    <button
                        class="action-button discard"
                        disabled={busy}
                        aria-label={`${name}: give up its ${train.definitionId}-train`}
                        onclick={() => onExchange(companyId, train.id)}
                        >Give up <TrainBadge
                            name={train.definitionId}
                            color={trainColors[train.definitionId] ?? '#888'}
                        /></button
                    >
                {/each}
            </div>
        {/each}
    {:else}
        <ul class="companies" aria-label="Companies">
            {#each companyIds as companyId (companyId)}
                {@const name = companyName(companyId)}
                <li>
                    <button
                        class="company"
                        disabled={busy}
                        title={`${name} takes the ${trainName}-train`}
                        aria-label={`${name} takes the ${trainName}-train`}
                        onclick={() => onExchange(companyId)}
                        ><CompanyToken appearance={stations[companyId]} size={TokenSize} /></button
                    >
                </li>
            {/each}
        </ul>
    {/if}
</TitlePanel>

<style>
    .companies {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
        margin: 4px 0 0;
        padding: 0;
        list-style: none;
    }
    .company {
        display: block;
        padding: 3px;
        border: 0;
        border-radius: 50%;
        background: none;
        cursor: pointer;
    }
    .company:hover:not(:disabled),
    .company:focus-visible {
        outline: 2px solid #bd865e;
        outline-offset: 1px;
    }
    .company:disabled {
        cursor: default;
        opacity: 0.6;
    }
    .discards {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 8px;
    }
    .token,
    .company :global(svg),
    .token :global(svg) {
        display: block;
    }
    .discard {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
</style>
