<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import PieceIcon from './PieceIcon.svelte'

    const session = getGameSession()
    const { city } = session

    const keepInSight = (node: HTMLElement) =>
        node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
</script>

<div class="aside">
    {#each city.aside as building (building.id)}
        <button
            type="button"
            class:held={city.lifted?.id === building.id}
            aria-pressed={city.lifted?.id === building.id}
            onclick={() => city.lift(building)}
            {@attach city.lifted?.id === building.id && keepInSight}
            ><PieceIcon
                type={building.type}
                size={building.size}
                house={building.house}
                saint={building.saint}
                square={session.compact ? 13 : 22}
            /><span>{BUILDING_WORDS[building.type].short}</span></button
        >
    {:else}
        <p>Choose a building or a grave in your cities.</p>
    {/each}
</div>

<style>
    .aside {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        align-content: flex-start;
        gap: 6px;
        padding: 4px;
    }

    p {
        margin: 3px 0 0;
    }

    button {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 7px;
        border: 2px solid transparent;
        font-size: 14.5px;
        font-weight: 700;
    }

    .held {
        border-color: var(--aq-ink);
        background: var(--aq-paper-bright);
    }

    @container game (width < 780px) {
        .aside {
            flex-wrap: nowrap;
            overflow-x: auto;
            padding: 0;
            scrollbar-width: none;
        }

        button {
            flex: none;
            flex-direction: row;
            gap: 7px;
            height: 58px;
            padding: 1px 8px 1px 5px;
        }
    }
</style>
