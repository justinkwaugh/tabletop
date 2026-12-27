<script lang="ts">
    import { SQUARE } from '$lib/city/pieceShape.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cityName } from '$lib/words/cityNames.js'
    import CityStage from './CityStage.svelte'
    import PlaceTabs from './PlaceTabs.svelte'
    import PlainCity from './PlainCity.svelte'
    import PhoneStage from './phone/PhoneStage.svelte'
    import PlayerChoice from './phone/PlayerChoice.svelte'
    import RailButton from './phone/RailButton.svelte'

    const session = getGameSession()

    let width = $state(0)
    let height = $state(0)

    const cities = $derived(session.host.cities.cities)
    const guest = $derived(session.host.playerId !== session.me?.playerId)

    const others = $derived(
        session.gameState.turnManager.turnOrder
            .filter((playerId) => playerId !== session.me?.playerId)
            .map((playerId) => session.gameState.getPlayerState(playerId))
    )
    const only = $derived(others.length === 1 ? others[0] : undefined)
    let choosing = $state(false)

    // Room for the keys comes off the pictures of the cities.
    const keys = $derived(1 + Number(guest && session.me !== undefined) + Number(!only || !guest))

    const holding = $derived(session.city.inHand !== undefined && !session.city.laysOut)
    const roomy = $derived(new Set(session.city.places.map(({ placement }) => placement.cityId)))
</script>

{#snippet stage()}
    <div class="stage" bind:clientWidth={width} bind:clientHeight={height}>
        {#if width > 0 && height > 0}
            <CityStage {width} {height} only={session.compact ? session.front : undefined} />
        {/if}
    </div>
{/snippet}

{#if session.compact}
    <PhoneStage>
        <div class="one">
            {#if guest}
                <p class="whose">{session.getPlayerName(session.host.playerId)}’s cities</p>
            {/if}
            {@render stage()}
        </div>
        {#snippet rail()}
            {#if cities.length > 1}
                <div
                    class="cities"
                    class:crowded={keys > 2 && cities.length > 2}
                    class:long={keys + cities.length > 4}
                    style:--keys={keys}
                    style:--cities={cities.length}
                >
                    {#each cities as city, index (city.id)}
                        <button
                            type="button"
                            class="city"
                            class:open={city.id === session.front}
                            class:taken={holding && !guest && !roomy.has(city.id)}
                            aria-pressed={city.id === session.front}
                            aria-label={cityName(index)}
                            onclick={() => session.showCity(city.id)}
                        >
                            <svg
                                viewBox="0 0 {city.size * SQUARE} {city.size * SQUARE}"
                                aria-hidden="true"><PlainCity {city} player={session.host} /></svg
                            >
                        </button>
                    {/each}
                </div>
            {/if}
            {#if guest && session.me}
                {@const { playerId } = session.me}
                <RailButton
                    picture="cities"
                    label="Yours"
                    onclick={() => session.visit(playerId)}
                />
            {/if}
            {#if only && !guest}
                <RailButton
                    picture="others"
                    label="Theirs"
                    disabled={!only.hasCities}
                    onclick={() => session.visit(only.playerId)}
                />
            {:else if !only}
                <RailButton
                    picture="others"
                    label="Others"
                    pressed={choosing}
                    disabled={!others.some(({ hasCities }) => hasCities)}
                    onclick={() => (choosing = !choosing)}
                />
            {/if}
            <RailButton picture="map" label="Map" onclick={() => session.goTo('countryside')} />
            {#if choosing}
                <PlayerChoice players={others} onclose={() => (choosing = false)} />
            {/if}
        {/snippet}
    </PhoneStage>
{:else}
    <PlaceTabs />
    <div class="view">{@render stage()}</div>
{/if}

<style>
    .view {
        display: flex;
        flex: 1;
        min-height: 0;
        margin-top: 8px;
    }

    .stage {
        display: grid;
        flex: 1;
        place-items: center;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
    }

    .one {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .whose {
        flex: none;
        margin: 0;
        padding: 3px 8px 0;
        overflow: hidden;
        font-weight: 700;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .cities {
        display: flex;
        flex-direction: column;
        gap: 1px;
    }

    .city {
        width: clamp(31px, (100cqh - var(--keys) * 52px) / var(--cities) - 1px, 52px);
        padding: 2px;
        border: 2px solid transparent;
    }

    .city svg {
        display: block;
        width: 100%;
    }

    .open {
        border-color: var(--aq-on-table);
    }

    .taken {
        opacity: 0.4;
    }

    @container stage (max-aspect-ratio: 1/1) {
        .cities {
            flex-direction: row;
        }

        .city {
            width: clamp(31px, (100cqw - var(--keys) * 88px) / var(--cities) - 1px, 52px);
        }
    }

    /* Too narrow for the pictures and the keys in one row. */
    @container stage (max-aspect-ratio: 1/1) and (width < 230px) {
        .long {
            flex: 1 0 100%;
            justify-content: center;
        }
    }

    /* Too low for all the pictures one above the other: two by two. */
    @container stage (height < 290px) and (min-aspect-ratio: 1/1) {
        .crowded {
            display: grid;
            grid-template-columns: 1fr 1fr;
        }
    }

    @container stage (height < 225px) and (min-aspect-ratio: 1/1) {
        .cities {
            display: grid;
            grid-row: 1 / span var(--keys);
            grid-template-columns: 1fr 1fr;
        }

        .city {
            width: 40px;
        }
    }
</style>
