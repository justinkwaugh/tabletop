<script lang="ts">
    import type { TermLine } from '$lib/utils/contractSummary.js'

    // A contract's terms: what each line is about, then the line.
    let { lines }: { lines: readonly TermLine[] } = $props()
</script>

<dl>
    {#each lines as { label, text, items } (label)}
        <dt>{label}</dt>
        <dd>
            {text}
            {#if items}
                <div class="items">
                    {#each items as item (item.name)}
                        <span class="name">{item.name}</span><span>{item.text}</span>
                    {/each}
                </div>
            {/if}
        </dd>
    {/each}
</dl>

<style>
    dl {
        display: grid;
        grid-template-columns: var(--label-width, max-content) minmax(0, 1fr);
        gap: var(--line-gap, 2px) 10px;
        margin: 0;
    }

    dt {
        color: #e8c35a;
        font-weight: 400;
    }

    dd {
        margin: 0;
    }

    .items {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: 0 16px;
        margin-top: 2px;
    }

    .name {
        color: #e8c35a;
        font-variant-numeric: tabular-nums;
    }
</style>
