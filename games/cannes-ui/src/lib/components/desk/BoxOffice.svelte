<script lang="ts">
    import { GENRES } from '@tabletop/cannes'
    import { sweptTo } from '$lib/animators/leaderHand.js'
    import { stillArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GENRE_NAMES } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'

    // What a movie of each kind earns, in millions, as the countdown on a film leader: the hand has
    // gone all the way round at the most a movie can earn. In a narrow place only numbers show.
    let { brief = false }: { brief?: boolean } = $props()

    const session = getGameSession()
    const { popularity } = $derived(session.gameState)

    const label = $derived(
        `Box office: ${GENRES.map((genre) => `${GENRE_NAMES[genre]} ${popularity[genre]}`).join(', ')}`
    )
</script>

{#if brief}
    <div class="brief" class:small={session.layout.small} role="img" aria-label={label}>
        {#each GENRES as genre (genre)}
            <span
                ><ItemArt item={genre} size={session.layout.small ? 21 : 26} /><b
                    >{popularity[genre]}</b
                ></span
            >
        {/each}
    </div>
{:else}
    <div class="leaders" role="img" aria-label={label}>
        {#each GENRES as genre (genre)}
            <div
                class="leader"
                title="{GENRE_NAMES[genre]} movies earn €{popularity[genre]} million"
            >
                <svg viewBox="0 0 84 64" aria-hidden="true">
                    <rect width="84" height="64" fill="#dcd9cf"></rect>
                    <circle
                        class="hand"
                        cx="42"
                        cy="32"
                        r="29"
                        pathLength="100"
                        stroke-dasharray={sweptTo(popularity[genre])}
                        {@attach session.animator.hand(genre)}
                    ></circle>
                    <path d="M0 32H84M42 0V64"></path>
                    <circle cx="42" cy="32" r="28"></circle>
                    <circle cx="42" cy="32" r="23.5"></circle>
                    <text x="42" y="46" text-anchor="middle">{popularity[genre]}</text>
                </svg>
                <img src={stillArt(genre)} width="84" height="64" alt="" draggable="false" />
            </div>
        {/each}
    </div>
{/if}

<style>
    .leaders {
        display: grid;
        flex: none;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        padding: 4px 12px 10px;
    }

    .leader {
        display: grid;
        gap: 3px;
        padding: 4px 9px;
        border-radius: 3px;
        background: var(--cn-film);
        background-image:
            repeating-linear-gradient(#0000 0 3px, var(--cn-hole) 3px 8px, #0000 8px 11px),
            repeating-linear-gradient(#0000 0 3px, var(--cn-hole) 3px 8px, #0000 8px 11px);
        background-repeat: no-repeat;
        background-position:
            2.5px 0,
            calc(100% - 2.5px) 0;
        background-size: 4px 100%;
    }

    .leader > * {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 3px;
    }

    circle,
    path {
        fill: none;
        stroke: var(--cn-ink);
        stroke-width: 1.5;
    }

    /* As wide as its radius, so the stroke fills the sector the hand has swept. */
    .hand {
        stroke: #aba79b;
        stroke-width: 58;
        rotate: -90deg;
        transform-origin: 42px 32px;
    }

    text {
        font: 700 40px/1 var(--cn-body);
        fill: var(--cn-ink);
    }

    .brief {
        display: flex;
        gap: 7px;
        justify-content: center;
    }

    .brief span {
        display: flex;
        gap: 3px;
        align-items: center;
    }

    .brief b {
        min-width: 17px;
        font-size: 18px;
        line-height: 1;
        color: var(--cn-ink);
    }

    .small {
        gap: 4px;
    }

    .small b {
        min-width: 14px;
        font-size: 15px;
    }
</style>
