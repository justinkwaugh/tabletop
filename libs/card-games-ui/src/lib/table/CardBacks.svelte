<script lang="ts">
    import type { Snippet } from 'svelte'

    // A hand seen from behind. Keyed by deal: a card played leaves its back hidden, which must not
    // come back as one of the next deal's.
    let { count, dealKey, back }: { count: number; dealKey: string | number; back: Snippet } =
        $props()
</script>

{#key dealKey}
    {#if count > 0}
        <div class="backs">
            {#each { length: count }, index (index)}
                <div class="back">{@render back()}</div>
            {/each}
        </div>
    {/if}
{/key}

<style>
    .backs {
        display: flex;
    }

    .back + .back {
        margin-left: calc(-1 * var(--back-overlap, 24px));
    }
</style>
