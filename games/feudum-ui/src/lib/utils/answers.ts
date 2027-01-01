import type { Attachment } from 'svelte/attachments'

/** A touch browser aims a tap at the nearest listener; a delegated one leaves it deaf. */
export function answers(onPress: (event: MouseEvent) => void): Attachment<SVGElement> {
    return (node) => {
        node.addEventListener('click', onPress)
        return () => node.removeEventListener('click', onPress)
    }
}
