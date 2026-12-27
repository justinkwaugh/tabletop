<script lang="ts">
    // Badal tokens are the box's red discs, here with the knife of a blood feud, and how many there are.
    let { count, size = 17 }: { count?: number; size?: number } = $props()
</script>

<span class="tokens" style:font-size="{size * 0.92}px">
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
        <circle cx="10" cy="10.6" r="8.8" fill="#5e1712"></circle>
        <circle cx="10" cy="9.4" r="8.8" fill="#b3352b"></circle>
        <path d="M4.6 14.6 7 12.2l1.6 1.6-2.4 2.4z M7.6 11.2 15.8 3.6c.1 3.6-1.7 7.2-5.3 10.2z"
        ></path>
    </svg>
    {#if count !== undefined}
        <span class="count"
            >{count}<span class="unseen">
                {count === 1 ? 'Badal token' : 'Badal tokens'}</span
            ></span
        >
    {/if}
</span>

<style>
    .tokens {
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
        fill: #f6e9d8;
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
