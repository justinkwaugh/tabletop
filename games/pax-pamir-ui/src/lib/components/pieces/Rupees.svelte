<script lang="ts">
    // Rupees are the box's white discs, a silver coin here, with how many there are.
    let {
        count,
        size = 17,
        spelled = false,
        bare = false
    }: {
        count: number
        size?: number
        // "3 rupees" in full, for a sentence.
        spelled?: boolean
        // The coin alone, where the number stands beside it already.
        bare?: boolean
    } = $props()
</script>

<span class="rupees" style:font-size="{size * 0.92}px">
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
        <circle cx="10" cy="10.6" r="8.8" fill="#8d8579"></circle>
        <circle cx="10" cy="9.4" r="8.8" fill="#e9e4d8"></circle>
        <circle cx="10" cy="9.4" r="6.6" fill="none" stroke="#8d8579" stroke-width="1"></circle>
        <path d="M6.9 6.1h6.2M6.9 8.5h6.2M7 6.1h1.6c3.6 0 3.6 4.8 0 4.8H7l4.4 3.4" fill="none"
        ></path>
    </svg>
    <span class="count" class:unseen={bare}
        >{count}{#if spelled}{count === 1 ? ' rupee' : ' rupees'}{:else}<span class="unseen"
                >{count === 1 ? ' rupee' : ' rupees'}</span
            >{/if}</span
    >
</span>

<style>
    /* Holds the words only a screen reader sees, which would otherwise stretch the whole table. */
    .rupees {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
        white-space: nowrap;
    }
    svg {
        flex-shrink: 0;
    }
    path {
        stroke: #4a4238;
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .count {
        font-weight: 700;
        font-variant-numeric: lining-nums tabular-nums;
    }
    .unseen {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }
</style>
