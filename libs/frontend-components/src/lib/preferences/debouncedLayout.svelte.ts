import { untrack } from 'svelte'

export class DebouncedLayout {
    ready = $state(false)
    value: unknown = $state.raw(null)
    private key: string | undefined
    private baseline: unknown
    private epoch = 0
    private revision = 0
    private timer: ReturnType<typeof setTimeout> | undefined
    private dirty = false
    private saving = false
    /** A save was asked for while another was under way. */
    private saveNext = false
    private disposed = false

    constructor(
        snapshot: () => { ready: boolean; key: string | undefined; value: unknown },
        private persist: (value: unknown) => Promise<boolean>
    ) {
        $effect(() => {
            const current = snapshot()
            if (!current.ready) {
                untrack(() => {
                    clearTimeout(this.timer)
                    this.epoch++
                    this.key = undefined
                    this.dirty = false
                    this.saving = false
                    this.saveNext = false
                    this.ready = false
                })
                return
            }
            untrack(() => {
                if (current.key !== this.key) {
                    clearTimeout(this.timer)
                    this.epoch++
                    this.revision++
                    this.dirty = false
                    this.saving = false
                    this.saveNext = false
                    this.key = current.key
                    this.baseline = current.value
                    this.value = current.value
                    this.recover()
                } else if (!this.dirty && !this.saving) {
                    this.baseline = current.value
                    this.value = current.value
                }
                this.ready = true
            })
        })
        $effect(() => () => {
            this.disposed = true
            clearTimeout(this.timer)
        })
    }

    /** Whether a change waits to be saved, and is not being saved now. */
    get waiting(): boolean {
        return this.dirty && !this.saving
    }

    change = (value: unknown) => {
        if (JSON.stringify(value) === JSON.stringify(this.value)) return
        this.value = value
        this.revision++
        this.dirty = true
        this.backup()
        this.schedule()
    }

    private schedule() {
        clearTimeout(this.timer)
        this.timer = setTimeout(() => {
            void this.save()
        }, 3000)
    }

    private backup() {
        if (!this.key) return
        try {
            localStorage.setItem(
                this.key,
                JSON.stringify({ base: this.baseline, value: this.value })
            )
        } catch {
            /* Storage can be disabled by the browser. */
        }
    }

    private recover() {
        if (!this.key) return
        try {
            const raw = localStorage.getItem(this.key)
            if (!raw) return
            const draft: unknown = JSON.parse(raw)
            if (
                draft &&
                typeof draft === 'object' &&
                'base' in draft &&
                'value' in draft &&
                JSON.stringify(draft.base) === JSON.stringify(this.baseline)
            ) {
                this.value = draft.value
                this.dirty = true
                this.schedule()
            } else localStorage.removeItem(this.key)
        } catch {
            /* Ignore corrupt or unavailable recovery storage. */
        }
    }

    save = async () => {
        clearTimeout(this.timer)
        if (this.saving) this.saveNext = true
        if (!this.dirty || this.saving || this.disposed) return
        this.saveNext = false
        const epoch = this.epoch
        const revision = this.revision
        const key = this.key
        const value = this.value
        this.saving = true
        let saved: boolean
        try {
            saved = await this.persist(value)
        } catch {
            saved = false
        }
        if (this.disposed || epoch !== this.epoch || key !== this.key) return
        this.saving = false
        if (saved) this.baseline = value
        if (revision !== this.revision) {
            this.backup()
            if (this.saveNext) void this.save()
            else this.schedule()
            return
        }
        if (!saved) return
        this.dirty = false
        if (key) {
            try {
                localStorage.removeItem(key)
            } catch {
                /* Optional recovery storage. */
            }
        }
    }
}
