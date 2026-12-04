<script lang="ts">
    import type { CompanyMark } from '../session/titlePresentation.js'
    let {
        marks,
        placement
    }: {
        marks: readonly CompanyMark[]
        placement: 'among-trains' | 'after-name' | 'under-token'
    } = $props()
</script>

<span class={placement}
    >{#each marks as mark (mark.label)}{#if mark.imageUrl}<img
                src={mark.imageUrl}
                alt={mark.description}
                title={mark.description}
            />{:else}<span class="chip" title={mark.description} aria-label={mark.description}
                >{mark.label}</span
            >{/if}{/each}</span
>

<style>
    .among-trains {
        display: contents;
    }
    .after-name,
    .under-token {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 2px;
    }
    .after-name {
        margin-left: 6px;
        vertical-align: middle;
    }
    /* No wider than the company's token. */
    .under-token {
        flex-wrap: wrap;
        justify-content: center;
        max-width: 34px;
    }
    img {
        width: 24px;
        height: 24px;
        cursor: help;
    }
    .after-name img {
        width: 13px;
        height: 13px;
    }
    .under-token img {
        width: 16px;
        height: 16px;
    }
    .chip {
        padding: 0 5px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 3px;
        background: #111418;
        color: #e8edf2;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.05em;
        line-height: 15px;
        text-transform: uppercase;
        cursor: help;
    }
</style>
