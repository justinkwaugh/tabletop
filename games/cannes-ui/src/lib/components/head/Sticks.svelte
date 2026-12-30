<script lang="ts">
    import type { Attachment } from 'svelte/attachments'

    let { upper }: { upper?: Attachment<HTMLElement> } = $props()
</script>

<div class="sticks" aria-hidden="true">
    <i class="upper" {@attach upper}></i>
    <i class="lower"></i>
</div>

<style>
    .sticks {
        --stick: 17px;
        --stripe: 60px;
        display: grid;
        flex: none;
        gap: 3px;
        padding-top: 3px;
        overflow: hidden;
        background: var(--cn-film);
    }

    i {
        display: block;
        height: var(--stick);
        background: repeating-linear-gradient(
            118deg,
            var(--cn-light) 0 calc(var(--stripe) / 2),
            #1b1c1e calc(var(--stripe) / 2) var(--stripe)
        );
    }

    .upper {
        transform-origin: 0 100%;
    }

    .lower {
        background: repeating-linear-gradient(
            62deg,
            var(--cn-light) 0 calc(var(--stripe) / 2),
            #1b1c1e calc(var(--stripe) / 2) var(--stripe)
        );
    }

    @container table (width < 780px) {
        .sticks {
            --stick: 7px;
            --stripe: 30px;
            gap: 2px;
            padding-top: 0;
        }
    }
</style>
