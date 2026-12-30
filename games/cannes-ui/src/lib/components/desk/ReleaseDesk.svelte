<script lang="ts">
    import { countItems, GENRES } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { itemName, movieWords } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'

    const session = getGameSession()
    const movies = $derived(
        GENRES.flatMap((genre) =>
            Array.from({ length: session.movies[genre] }, (_, index) => ({
                genre,
                key: `${genre} ${index}`,
                isReleased: index < session.releasing[genre]
            }))
        )
    )
    const count = $derived(countItems(session.releasing))
    const profit = $derived(session.gameState.profitOf(session.releasing))
</script>

<div class="premiere">
    <div class="movies">
        {#each movies as { genre, key, isReleased } (key)}
            <button
                type="button"
                class="movie"
                aria-pressed={isReleased}
                aria-label="Release the {itemName(genre)}"
                onclick={() => session.keepMovie(genre, isReleased)}
                ><ItemArt item={genre} size={session.layout.compact ? 58 : 84} /><b
                    >€{session.gameState.popularity[genre]}</b
                ><span>{isReleased ? 'Release' : 'Keep'}</span></button
            >
        {/each}
    </div>
    <button
        type="button"
        class="cn-key marked go"
        disabled={count === 0}
        aria-label="Release {count} {movieWords(count)} for €{profit} million"
        onclick={() => session.release()}>Release {count} · €{profit}</button
    >
</div>

<style>
    .premiere {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 22px;
        align-items: center;
        justify-content: center;
    }

    .movies {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: center;
    }

    .movie {
        display: grid;
        justify-items: center;
        min-width: 66px;
        padding: 6px 6px 4px;
        border: 2px solid var(--cn-off);
        border-radius: 5px;
        font-size: 15px;
        font-weight: 600;
        line-height: 18px;
        color: var(--cn-quiet);
        touch-action: manipulation;
    }

    .movie[aria-pressed='true'] {
        border-color: var(--cn-ink);
        color: var(--cn-ink);
        background: #fff;
        box-shadow: inset 0 0 0 3px var(--cn-gold);
    }

    .movie[aria-pressed='false'] > :global(.item) {
        opacity: 0.45;
    }

    .movie:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: 1px;
    }

    .go {
        min-height: 56px;
        font-size: 22px;
    }

    .go:not(:disabled) {
        color: #fff;
        background: var(--cn-pencil);
    }

    @media (hover: hover) {
        .go:not(:disabled):hover {
            color: #fff;
            background: #dd3d25;
        }
    }
</style>
