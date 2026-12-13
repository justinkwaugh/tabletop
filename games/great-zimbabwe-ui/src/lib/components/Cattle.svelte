<script lang="ts">
    let { count }: { count: number | string } = $props()
</script>

<span class="head"
    >{count}<svg class="cattle" viewBox="0 0 24 20" aria-hidden="true">
        <path
            d="M1 1.5c.6 3.6 2.7 5.6 5.7 6.1L6 9.4c-.4 1.3-.2 2.6.5 3.9l2 3.9c.7 1.4 1.9 2.1 3.5 2.1s2.800-.7 3.500-2.100l2-3.900c.7-1.300.9-2.600.5-3.900l-.7-1.800c3-.5 5.100-2.500 5.700-6.100-1.800 2.300-4 3.200-6.700 2.900-1.200-.9-2.700-1.300-4.300-1.300s-3.100.4-4.300 1.300C5 4.700 2.800 3.800 1 1.500Z"
            fill="currentColor"
        ></path>
    </svg></span
>

<style>
    .head {
        display: inline-block;
        white-space: nowrap;
    }
    /* A little taller than the figures, and centred on them: where the font's cap height cannot
       be asked for, that of the text face stands in. */
    .cattle {
        display: inline-block;
        width: 1.05em;
        height: 0.875em;
        margin-left: 0.22em;
        vertical-align: -0.073em;
    }
    @supports (height: 1cap) {
        .cattle {
            width: 1.44cap;
            height: 1.2cap;
            vertical-align: -0.1cap;
        }
    }
</style>
