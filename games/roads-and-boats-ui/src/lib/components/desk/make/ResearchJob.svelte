<script lang="ts">
    import { SUBJECT_NAMES } from '@tabletop/roads-and-boats'
    import { researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const { production } = getGameSession()
</script>

<div class="subjects">
    {#each production.subjects as subject (subject)}
        <button
            type="button"
            disabled={production.ahead.length > 0}
            onclick={() => production.research(subject)}
        >
            <img src={researchArt(subject)} alt="" />{SUBJECT_NAMES[subject]}
        </button>
    {/each}
</div>

<style>
    .subjects {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
        gap: 6px;
        padding: 4px 0;
    }

    button {
        display: flex;
        align-items: center;
        gap: 7px;
        min-height: 48px;
        padding: 3px 7px 3px 3px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1.05;
        text-align: left;
        background: var(--rb-paper);
        touch-action: manipulation;
    }

    button:disabled {
        opacity: 0.6;
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }

    img {
        flex: none;
        width: 31px;
        height: 40px;
        border: 1px solid var(--rb-ink);
        border-radius: 2px;
        object-fit: cover;
    }
</style>
