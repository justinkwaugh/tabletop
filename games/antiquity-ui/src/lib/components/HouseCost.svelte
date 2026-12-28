<script lang="ts">
    import type { Cost } from '@tabletop/antiquity'
    import { kindsAsked } from '$lib/words/costWords.js'

    let {
        house,
        cost,
        free = false,
        off = false,
        held = false,
        note
    }: {
        house: number
        cost: Cost
        free?: boolean
        off?: boolean
        held?: boolean
        note?: string
    } = $props()
</script>

<span class="house" class:off class:held>
    <b>{house}</b>
    {#each kindsAsked(cost) as word (word)}<span>{word.replace('different ', '')}</span>{:else}<span
            >{free ? 'free' : ''}</span
        >{/each}
    {#if note}<span class="note">{note}</span>{/if}
</span>

<style>
    .house {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-height: 78px;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
    }

    b {
        height: 41px;
        font-family: var(--aq-display);
        font-size: 28px;
        font-weight: 600;
        font-variation-settings: 'opsz' 9;
        line-height: 40px;
    }

    .off {
        font-weight: 500;
        color: var(--aq-list-off);
    }

    .off b {
        font-weight: 500;
    }

    .held {
        color: var(--aq-ink);
    }

    .note {
        font-size: 13.5px;
        font-weight: 500;
    }
</style>
