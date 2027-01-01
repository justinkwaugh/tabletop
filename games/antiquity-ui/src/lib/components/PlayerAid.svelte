<script lang="ts">
    import { costSize, mayBuildAgain, productsOf, type Cost } from '@tabletop/antiquity'
    import { modal } from '@tabletop/frontend-components'
    import {
        aidBuilding,
        aidHouses,
        aidProducers,
        aidSettlements,
        type AidBuilding,
        type AidProducer
    } from '$lib/model/buildingAid.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS, fewLeft, PALETTE } from '$lib/words/buildingWords.js'
    import { allMustDiffer } from '$lib/words/costWords.js'
    import { PRODUCER_KIND_WORDS } from '$lib/words/goodWords.js'
    import { SETTLEMENT_WORDS } from '$lib/words/settlementWords.js'
    import CostTag from './CostTag.svelte'
    import GoodToken from './GoodToken.svelte'
    import HouseCost from './HouseCost.svelte'
    import ListRow from './ListRow.svelte'
    import ListSection from './ListSection.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import SettlementIcon from './SettlementIcon.svelte'

    const session = getGameSession()

    const settlements = $derived(aidSettlements(session.gameState, session.aidPlayer))
    const producers = $derived(aidProducers(session.gameState, session.aidPlayer))
    const houses = $derived(aidHouses(session.aidPlayer))
    const groups = $derived(
        PALETTE.map(({ title, buildings }) => ({
            title,
            entries: buildings.map((type) =>
                aidBuilding(session.gameState, session.aidPlayer, type)
            )
        }))
    )
    const close = () => (session.aidOpen = false)

    function standing({ building, built, left }: AidBuilding): string[] {
        const stands = built > 0 && (mayBuildAgain(building) ? `${built} built` : 'Built')
        return [stands, fewLeft(left)].filter((word) => typeof word === 'string')
    }

    function producerStanding({ freeSeedEachRound, left }: AidProducer): string[] {
        return [freeSeedEachRound && 'One a round free', fewLeft(left)].filter(
            (word) => typeof word === 'string'
        )
    }
</script>

{#snippet price(cost: Cost, open: boolean, words: string[], seeded = false)}
    <span class="price" class:done={!open}
        >{#if seeded}1 of the good it gives{:else}<CostTag {cost} size={25} />{/if}</span
    >
    {#each words as word (word)}<span class="standing">{word}</span>{/each}
{/snippet}

{#if session.aidOpen}
    <dialog
        aria-label="Player aid"
        {@attach modal}
        onclose={close}
        onclick={({ target, currentTarget }) => {
            if (target === currentTarget) close()
        }}
    >
        <div class="sheet">
            <header>
                <h2>
                    {#if session.aidPlayer && !session.me}
                        {session.getPlayerName(session.aidPlayer.playerId)}’s buildings
                    {:else}Buildings{/if}
                </h2>
                <button type="button" class="aq-button" onclick={close}>Close</button>
            </header>
            <div class="body">
                <div class="groups">
                    {#each groups as { title, entries } (title)}
                        <div class="group">
                            <ListSection {title} note="Cost" noteAtEnd>
                                {#each entries as entry (entry.building)}
                                    {@const words = BUILDING_WORDS[entry.building]}
                                    <ListRow
                                        name={words.short}
                                        gist={words.gist}
                                        off={!entry.mayBuildAnother}
                                    >
                                        {#snippet shape()}<PieceIcon
                                                type={entry.building}
                                                square={20}
                                                tallest={54}
                                            />{/snippet}
                                        {#snippet end()}
                                            {@render price(
                                                entry.cost,
                                                entry.mayBuildAnother,
                                                standing(entry)
                                            )}
                                        {/snippet}
                                    </ListRow>
                                {/each}
                            </ListSection>
                        </div>
                    {/each}
                    <div class="group countryside">
                        <ListSection title="Countryside" note="Cost" noteAtEnd>
                            {#each producers as producer (producer.kind)}
                                {@const words = PRODUCER_KIND_WORDS[producer.kind]}
                                <ListRow
                                    name={words.name}
                                    gist={words.gist}
                                    off={!producer.mayBuildAnother}
                                >
                                    {#snippet shape()}<span class="products"
                                            >{#each productsOf(producer.kind) as good (good)}<GoodToken
                                                    {good}
                                                    size={25}
                                                />{/each}</span
                                        >{/snippet}
                                    {#snippet end()}
                                        {@render price(
                                            producer.cost,
                                            producer.mayBuildAnother,
                                            producerStanding(producer),
                                            producer.seeded
                                        )}
                                    {/snippet}
                                </ListRow>
                            {/each}
                            {#each settlements as { kind, cost, built, mayBuildAnother } (kind)}
                                {@const words = SETTLEMENT_WORDS[kind]}
                                <ListRow name={words.name} gist={words.gist} off={!mayBuildAnother}>
                                    {#snippet shape()}<SettlementIcon
                                            {kind}
                                            fill={session.colorOf(session.aidPlayer?.playerId)}
                                            size={44}
                                        />{/snippet}
                                    {#snippet end()}
                                        {@render price(
                                            cost,
                                            mayBuildAnother,
                                            built > 0 ? [`${built} built`] : []
                                        )}
                                    {/snippet}
                                </ListRow>
                            {/each}
                        </ListSection>
                    </div>
                </div>
                <ListSection title="Houses" note="each brings a man">
                    <div class="houses">
                        {#each houses as { house, cost, built } (house)}
                            <HouseCost
                                {house}
                                {cost}
                                free={costSize(cost) === 0}
                                off={built}
                                note={allMustDiffer(cost) ? 'all different' : undefined}
                            />
                        {/each}
                    </div>
                </ListSection>
            </div>
        </div>
    </dialog>
{/if}

<style>
    dialog {
        width: min(1240px, 100vw - 16px);
        max-width: none;
        max-height: calc(100dvh - 16px);
        margin: auto;
        padding: 4px;
        border: 1px solid #17120d;
        overflow: hidden;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    dialog::backdrop {
        background: rgb(23 18 13 / 0.6);
    }

    .sheet {
        display: flex;
        flex-direction: column;
        max-height: calc(100dvh - 26px);
        border: 1px solid var(--aq-ink);
    }

    header {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        padding: 6px 8px 6px 14px;
        border-bottom: 1px solid var(--aq-rule);
    }

    h2 {
        margin: 0;
        font-family: var(--aq-display);
        font-size: 24px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        line-height: 1.2;
    }

    .body {
        min-height: 0;
        padding: 0 12px 10px;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--aq-rule) transparent;
    }

    .houses {
        display: grid;
        grid-template-columns: repeat(10, minmax(0, 1fr));
        padding-top: 2px;
    }

    .groups {
        columns: 3 340px;
        column-gap: 28px;
    }

    .group {
        padding: 6px 0 8px;
        break-inside: avoid;
    }

    .countryside {
        --aq-list-end: 116px;
    }

    .price :global(.cost) {
        justify-content: flex-end;
    }

    .products {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3px;
        max-width: 84px;
    }

    .products:has(:global(.good:nth-child(4))) {
        max-width: 56px;
    }

    .price {
        text-wrap: balance;
    }

    .done :global(.good) {
        opacity: 0.45;
    }

    .standing {
        font-size: 13.5px;
        font-weight: 500;
        white-space: nowrap;
    }

    @media (width < 780px) {
        .houses {
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
    }
</style>
