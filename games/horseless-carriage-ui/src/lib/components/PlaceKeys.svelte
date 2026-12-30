<script lang="ts">
    import type { IconName } from '$lib/images/icons.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Place } from '$lib/model/session.svelte.js'
    import LineIcon from '$lib/pieces/LineIcon.svelte'

    const session = getGameSession()

    const KEYS: Record<Place, { name: string; icon: IconName }> = {
        focus: { name: 'Garages', icon: 'garage' },
        race: { name: 'Race', icon: 'flag' },
        factory: { name: 'Factory', icon: 'factory' },
        market: { name: 'Market', icon: 'market' },
        research: { name: 'Research', icon: 'flask' }
    }
    const COMMON: readonly Place[] = ['factory', 'market', 'research']
    const places = $derived(COMMON.includes(session.home) ? COMMON : [session.home, ...COMMON])
    const nameOf = (place: Place) =>
        place === 'factory' && !session.me ? 'Factories' : KEYS[place].name
</script>

<nav aria-label="Show">
    {#each places as place (place)}
        {@const shown = session.place === place && (place !== 'factory' || session.isAtHome)}
        <button
            type="button"
            class:shown
            aria-pressed={shown}
            aria-label={nameOf(place)}
            title={nameOf(place)}
            onclick={() => (place === 'factory' ? session.showWorks() : session.goTo(place))}
        >
            <i><LineIcon name={KEYS[place].icon} /></i>
            <span>{nameOf(place)}</span>
        </button>
    {/each}
</nav>

<style>
    /* Hangs from the rail, right above what it changes. */
    nav {
        display: flex;
        flex: none;
        width: max-content;
        padding: 0 5px 5px;
        border-radius: 0 0 6px 6px;
        color: var(--hc-on-belt);
        background: var(--hc-ink);
    }

    button {
        display: flex;
        gap: 7px;
        align-items: center;
        min-height: 33px;
        padding: 2px 13px 3px;
        border-radius: 4px;
        font-size: 16px;
    }

    .shown {
        color: var(--hc-ink);
        background: var(--hc-on-belt);
    }

    i {
        display: contents;
    }

    button:focus-visible {
        outline: 3px solid var(--hc-gold);
        outline-offset: -3px;
    }

    @media (hover: hover) {
        button:not(.shown):hover {
            background: var(--hc-belt-hover);
        }
    }

    @container game (width < 1080px) {
        button {
            padding-inline: 11px;
        }

        i {
            display: none;
        }
    }

    /* On a phone one box in the bar with the companies, of icons alone. */
    @container game (width < 780px) {
        nav {
            max-width: 100%;
            padding: 0;
            border: 2.5px solid var(--hc-ink);
            border-radius: 5px;
            overflow: hidden;
            color: var(--hc-ink);
            background: var(--hc-cream);
        }

        button {
            justify-content: center;
            width: 33px;
            min-height: 31px;
            padding: 0;
            border-radius: 0;
        }

        button + button {
            border-left: 2px solid var(--hc-ink);
        }

        button:focus-visible {
            outline-color: var(--hc-pick);
        }

        .shown {
            color: var(--hc-cream);
            background: var(--hc-ink);
        }

        i {
            display: contents;
        }

        span {
            display: none;
        }
    }

    @media (hover: hover) {
        @container game (width < 780px) {
            button:not(.shown):hover {
                background: var(--hc-cream-low);
            }
        }
    }
</style>
