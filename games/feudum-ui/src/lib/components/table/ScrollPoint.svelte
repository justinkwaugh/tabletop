<script lang="ts">
    /**
     * docs/phone-rendering.md, Scrollable stays scrollable. Without `atEnd` the scroller must be
     * positioned.
     */
    let { atEnd = false }: { atEnd?: boolean } = $props()
</script>

{#if atEnd}
    <div class="end"><span class="point"></span></div>
{:else}
    <span class="point"></span>
{/if}

<style>
    .end {
        position: relative;
        flex-shrink: 0;
        height: 0;
    }

    .point {
        display: none;
    }

    @media (pointer: coarse) {
        .point {
            position: absolute;
            top: 100%;
            left: 0;
            display: block;
            width: 1px;
            height: 1px;
            pointer-events: none;
        }
    }
</style>
