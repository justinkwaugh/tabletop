<script lang="ts">
    import WritFace from './WritFace.svelte'

    /** R-4.4.4 */
    let { width }: { width: number } = $props()
</script>

<span class="under-deck">
    <WritFace faceShown={false} {width} />
    <svg
        viewBox="0 0 12 14"
        width={width * 0.8}
        height={width * 0.93}
        aria-hidden="true"
        data-under-arrow
    >
        <path
            d="M6 1.5 V10 M2.5 6.5 L6 10 L9.5 6.5 M2 12.5 H10"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
        ></path>
    </svg>
</span>

<style>
    .under-deck {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        line-height: 0;
    }
</style>
