import type { Attachment } from 'svelte/attachments'
import { on } from 'svelte/events'

/**
 * Shows a dialog modally for as long as it is mounted. Keys pressed meanwhile do not reach the
 * shortcuts that listen on the window, such as those for History and full screen.
 */
export const modal: Attachment<HTMLDialogElement> = (dialog) => {
    const releaseKeys = on(document, 'keydown', (event) => event.stopPropagation())
    dialog.showModal()
    return () => {
        releaseKeys()
        dialog.close()
    }
}
