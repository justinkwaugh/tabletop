<script lang="ts">
    import type { Snippet } from 'svelte'

    /**
     * A cream plate, so iron reads on the map. `dealt`, in px: R-3.11 the plate a Harvest's popup
     * draws.
     */
    let { children, dealt }: { children: Snippet; dealt?: number } = $props()
</script>

<span
    class="cream"
    class:dealt={dealt !== undefined}
    style:--good={dealt}
    data-cream-plate
    data-dealt-good={dealt === undefined ? undefined : ''}>{@render children()}</span
>

<style>
    .cream {
        display: inline-block;
        padding: 5px;
        border: 2px solid var(--feudum-good-plate-rim);
        border-radius: 8px;
        background: var(--feudum-good-plate);
    }

    .dealt {
        padding: calc(var(--good) * 4px / 34);
        border: 0;
        border-radius: calc(var(--good) * 8px / 34);
        line-height: 0;
    }
</style>
