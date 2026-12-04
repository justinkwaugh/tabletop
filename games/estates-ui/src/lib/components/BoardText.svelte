<script lang="ts">
    import { Text } from '@threlte/extras'
    import type { ComponentProps } from 'svelte'
    import boardFont from '$lib/fonts/NotoSans-Bold.woff'

    let props: Omit<ComponentProps<typeof Text>, 'font' | 'fontWeight'> = $props()
</script>

<Text {...props} font={boardFont} />
