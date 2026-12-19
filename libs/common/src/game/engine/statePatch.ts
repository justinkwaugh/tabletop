import jsonpatch from 'fast-json-patch'
import { CommonSubsequence, type SharedPair } from '../../util/commonSubsequence.js'
import { escapePointerSegment, unescapePointerSegment } from '../../util/jsonPointer.js'
import type { Patch, PatchOperation } from './gameAction.js'

export function createPatch(
    from: unknown,
    to: unknown,
    jsonCache?: WeakMap<object, string>
): Patch {
    return new PatchWriter(jsonCache).patchBetween(from, to)
}

export function applyPatchImmutable<T extends object>(document: T, patch: Patch): T {
    let current = document
    const copied = patch.length > 1 ? new WeakSet<object>() : undefined
    for (const operation of patch) {
        if (
            !Array.isArray(current) &&
            (operation.op === 'add' || operation.op === 'remove' || operation.op === 'replace') &&
            operation.path.length > 0 &&
            operation.path.startsWith('/')
        ) {
            current = applyPointerOperation(current, operation, copied)
        } else {
            current = jsonpatch.applyPatch(structuredClone(current), [operation]).newDocument
        }
    }
    return current
}

function isPrototypeKey(segment: string): boolean {
    return segment === '__proto__' || segment === 'constructor' || segment === 'prototype'
}

function parseBoundedArrayIndex(segment: string, maxExclusive: number, path: string): number {
    let index: number
    if (segment === '0') {
        index = 0
    } else if (segment.length === 0 || segment.startsWith('0')) {
        throw Error(`Invalid JSON pointer array index "${segment}"`)
    } else {
        index = Number(segment)
        if (!Number.isSafeInteger(index) || index < 0 || String(index) !== segment) {
            throw Error(`Invalid JSON pointer array index "${segment}"`)
        }
    }
    if (index >= maxExclusive) {
        throw Error(`JSON pointer array index out of bounds in "${path}"`)
    }
    return index
}

function ensureWritableArray(array: unknown[], copied: WeakSet<object> | undefined): unknown[] {
    if (copied?.has(array)) return array
    const copy = array.slice()
    copied?.add(copy)
    return copy
}

function ensureWritableObject<T extends object>(value: T, copied: WeakSet<object> | undefined): T {
    if (copied?.has(value)) return value
    const copy: T = { ...value }
    copied?.add(copy)
    return copy
}

function applyPointerOperation<T extends object>(
    document: T,
    operation: Extract<PatchOperation, { op: 'add' | 'remove' | 'replace' }>,
    copied: WeakSet<object> | undefined
): T {
    const rawSegments = operation.path.slice(1).split('/')
    const lastIndex = rawSegments.length - 1
    const leafSegment = unescapePointerSegment(rawSegments[lastIndex])
    if (isPrototypeKey(leafSegment)) {
        throw Error(`Attempt to modify prototype property "${leafSegment}" in "${operation.path}"`)
    }

    if (lastIndex === 0) {
        if (operation.op === 'remove' && !Object.hasOwn(document, leafSegment)) {
            return document
        }
        const root = ensureWritableObject(document, copied)
        if (operation.op === 'remove') {
            Reflect.deleteProperty(root, leafSegment)
        } else {
            Reflect.set(root, leafSegment, operation.value)
        }
        return root
    }

    const ancestors: object[] = new Array(lastIndex)
    const keys: (string | number)[] = new Array(lastIndex)

    let cursor: unknown = document
    for (let i = 0; i < lastIndex; i++) {
        if (typeof cursor !== 'object' || cursor === null) {
            throw Error(`Cannot traverse missing JSON pointer parent in "${operation.path}"`)
        }
        const segment = unescapePointerSegment(rawSegments[i])
        if (isPrototypeKey(segment)) {
            throw Error(
                `Attempt to traverse prototype property "${segment}" in "${operation.path}"`
            )
        }
        ancestors[i] = cursor
        if (Array.isArray(cursor)) {
            const index = parseBoundedArrayIndex(segment, cursor.length, operation.path)
            keys[i] = index
            cursor = cursor[index]
        } else {
            if (!Object.hasOwn(cursor, segment)) {
                throw Error(`Cannot traverse missing JSON pointer parent in "${operation.path}"`)
            }
            keys[i] = segment
            cursor = Reflect.get(cursor, segment)
        }
    }

    if (typeof cursor !== 'object' || cursor === null) {
        throw Error(`Cannot apply patch operation to non-object target in "${operation.path}"`)
    }

    let updated: object
    if (Array.isArray(cursor)) {
        const target = ensureWritableArray(cursor, copied)
        if (operation.op === 'add') {
            if (leafSegment === '-') {
                target.push(operation.value)
            } else {
                const index = parseBoundedArrayIndex(leafSegment, target.length + 1, operation.path)
                target.splice(index, 0, operation.value)
            }
        } else if (operation.op === 'remove') {
            const index = parseBoundedArrayIndex(leafSegment, target.length, operation.path)
            target.splice(index, 1)
        } else {
            const index = parseBoundedArrayIndex(leafSegment, target.length, operation.path)
            target[index] = operation.value
        }
        updated = target
    } else {
        if (operation.op === 'remove' && !Object.hasOwn(cursor, leafSegment)) {
            return document
        }
        const target = ensureWritableObject(cursor, copied)
        if (operation.op === 'remove') {
            Reflect.deleteProperty(target, leafSegment)
        } else {
            Reflect.set(target, leafSegment, operation.value)
        }
        updated = target
    }

    if (updated === cursor) return document

    for (let i = lastIndex - 1; i >= 1; i--) {
        const parent = ancestors[i]
        const key = keys[i]
        if (Array.isArray(parent) && typeof key === 'number') {
            const target = ensureWritableArray(parent, copied)
            target[key] = updated
            if (target === parent) return document
            updated = target
        } else {
            const target = ensureWritableObject(parent, copied)
            Reflect.set(target, key, updated)
            if (target === parent) return document
            updated = target
        }
    }

    const root = ensureWritableObject(document, copied)
    Reflect.set(root, keys[0], updated)
    return root
}

type WrittenOperation = { readonly operation: PatchOperation; readonly storedSize: number }

// fast-json-patch's compare pairs array elements by index, so one element leaving rewrites every later one.
class PatchWriter {
    private static readonly emptyOperationSize = '{"op":"","path":""},'.length
    private static readonly valueFieldSize = ',"value":'.length
    // Recorded games search past this only for a shuffle, which pairing by index serves as well.
    private static readonly searchStepsPerElement = 16

    private readonly written: WrittenOperation[] = []

    constructor(private readonly jsonCache?: WeakMap<object, string>) {}

    patchBetween(from: unknown, to: unknown): Patch {
        this.writeDifferences(from, to, '')
        return this.written.map(({ operation }) => operation)
    }

    private writeDifferences(from: unknown, to: unknown, path: string): void {
        if (from === to) return
        const firstOperation = this.written.length
        if (Array.isArray(from) && Array.isArray(to)) {
            this.writeArrayDifferences(from, to, path)
        } else if (PatchWriter.isRecord(from) && PatchWriter.isRecord(to)) {
            this.writeRecordDifferences(from, to, path)
        } else {
            this.writeValue('replace', path, to)
            return
        }
        this.replaceWholeIfSmaller(to, path, firstOperation)
    }

    private writeRecordDifferences(
        from: Record<string, unknown>,
        to: Record<string, unknown>,
        path: string
    ): void {
        for (const key of Object.keys(from)) {
            const value = from[key]
            if (value === undefined) continue
            const next = Object.hasOwn(to, key) ? to[key] : undefined
            if (next === value) continue
            const childPath = `${path}/${escapePointerSegment(key)}`
            if (next === undefined) this.writeRemoval(childPath)
            else this.writeDifferences(value, next, childPath)
        }
        for (const key of Object.keys(to)) {
            const value = to[key]
            if (value === undefined) continue
            if (Object.hasOwn(from, key) && from[key] !== undefined) continue
            this.writeValue('add', `${path}/${escapePointerSegment(key)}`, value)
        }
    }

    private writeArrayDifferences(
        from: readonly unknown[],
        to: readonly unknown[],
        path: string
    ): void {
        let start = 0
        while (
            start < from.length &&
            start < to.length &&
            PatchWriter.equal(from[start], to[start])
        )
            start++
        let fromEnd = from.length
        let toEnd = to.length
        while (
            fromEnd > start &&
            toEnd > start &&
            PatchWriter.equal(from[fromEnd - 1], to[toEnd - 1])
        ) {
            fromEnd--
            toEnd--
        }
        if (start === fromEnd && start === toEnd) return
        let fromAt = start
        let settled = start
        for (const [fromOffset, toOffset] of this.sharedElements(
            from.slice(start, fromEnd),
            to.slice(start, toEnd)
        )) {
            const fromShared = start + fromOffset
            const toShared = start + toOffset
            this.writeRun(
                from.slice(fromAt, fromShared),
                to.slice(settled, toShared),
                settled,
                path
            )
            this.writeDifferences(from[fromShared], to[toShared], `${path}/${toShared}`)
            fromAt = fromShared + 1
            settled = toShared + 1
        }
        this.writeRun(from.slice(fromAt, fromEnd), to.slice(settled, toEnd), settled, path)
    }

    // Two runs whose first and whose last elements differ share nothing unless they hold four elements between them.
    private sharedElements(leaving: readonly unknown[], joining: readonly unknown[]): SharedPair[] {
        const elements = leaving.length + joining.length
        if (leaving.length === 0 || joining.length === 0 || elements < 4) return []
        const ids = new Map<string | undefined, number>()
        const objectIds = new Map<object, number>()
        const jsonCache = this.jsonCache
        const idOf = (element: unknown) => {
            const isObj = typeof element === 'object' && element !== null
            if (isObj) {
                const byRef = objectIds.get(element)
                if (byRef !== undefined) return byRef
            }
            let json: string | undefined
            if (isObj && jsonCache !== undefined) {
                json = jsonCache.get(element)
                if (json === undefined) {
                    json = JSON.stringify(element)
                    if (json !== undefined) jsonCache.set(element, json)
                }
            } else {
                json = JSON.stringify(element)
            }
            const known = ids.get(json)
            const id = known !== undefined ? known : ids.size
            if (known === undefined) ids.set(json, id)
            if (isObj) objectIds.set(element, id)
            return id
        }
        const leavingIds = Int32Array.from(leaving, idOf)
        const leavingIdCount = ids.size
        const joiningIds = Int32Array.from(joining, idOf)
        if (joiningIds.every((id) => id >= leavingIdCount)) return []
        const workLimit = PatchWriter.searchStepsPerElement * elements
        return CommonSubsequence.between(leavingIds, joiningIds, workLimit) ?? []
    }

    private writeRun(
        leaving: readonly unknown[],
        joining: readonly unknown[],
        index: number,
        path: string
    ): void {
        const paired = Math.min(leaving.length, joining.length)
        for (let offset = 0; offset < paired; offset++) {
            this.writeDifferences(leaving[offset], joining[offset], `${path}/${index + offset}`)
        }
        for (let offset = leaving.length - 1; offset >= paired; offset--) {
            this.writeRemoval(`${path}/${index + offset}`)
        }
        for (let offset = paired; offset < joining.length; offset++) {
            this.writeValue('add', `${path}/${index + offset}`, joining[offset])
        }
    }

    private replaceWholeIfSmaller(to: unknown, path: string, firstOperation: number): void {
        if (path === '' || this.written.length - firstOperation < 2) return
        let nestedSize = 0
        for (let index = firstOperation; index < this.written.length; index++)
            nestedSize += this.written[index].storedSize
        const emptyReplaceSize = PatchWriter.storedSize('replace', path, '')
        const valueSize = PatchWriter.storedSizeUpTo(to, nestedSize - emptyReplaceSize)
        if (emptyReplaceSize + valueSize >= nestedSize) return
        this.written.length = firstOperation
        this.writeValue('replace', path, to)
    }

    private writeValue(op: 'add' | 'replace', path: string, value: unknown): void {
        if (
            value === null ||
            typeof value === 'boolean' ||
            (typeof value === 'number' && Number.isFinite(value)) ||
            typeof value === 'string'
        ) {
            const json = JSON.stringify(value)
            this.written.push({
                operation: { op, path, value },
                storedSize: PatchWriter.storedSize(op, path, json)
            })
            return
        }
        const json = JSON.stringify(value) ?? 'null'
        this.written.push({
            operation: { op, path, value: JSON.parse(json) },
            storedSize: PatchWriter.storedSize(op, path, json)
        })
    }

    private writeRemoval(path: string): void {
        this.written.push({
            operation: { op: 'remove', path },
            storedSize: PatchWriter.storedSize('remove', path)
        })
    }

    private static storedSize(op: string, path: string, valueJson?: string): number {
        const size = PatchWriter.emptyOperationSize + op.length + path.length
        return valueJson === undefined ? size : size + PatchWriter.valueFieldSize + valueJson.length
    }

    private static storedSizeUpTo(value: unknown, limit: number): number {
        if (typeof value === 'string') return value.length + '""'.length
        if (Array.isArray(value)) {
            let size = '[]'.length
            for (let index = 0; index < value.length && size <= limit; index++)
                size += PatchWriter.storedSizeUpTo(value[index], limit - size) + ','.length
            return size
        }
        if (!PatchWriter.isRecord(value)) return String(value).length
        let size = '{}'.length
        for (const key of Object.keys(value)) {
            if (size > limit) break
            if (value[key] === undefined) continue
            size += key.length + '"":,'.length
            size += PatchWriter.storedSizeUpTo(value[key], limit - size)
        }
        return size
    }

    // typebox's Value.Equal takes { a: undefined } for { b: 1 }.
    private static equal(left: unknown, right: unknown): boolean {
        if (left === right) return true
        if (Array.isArray(left)) {
            if (!Array.isArray(right) || left.length !== right.length) return false
            for (let index = 0; index < left.length; index++)
                if (!PatchWriter.equal(left[index], right[index])) return false
            return true
        }
        if (!PatchWriter.isRecord(left) || !PatchWriter.isRecord(right)) return false
        const keys = Object.keys(left)
        const rightKeys = Object.keys(right)
        if (keys.length !== rightKeys.length) return false
        for (let index = 0; index < keys.length; index++) {
            const key = keys[index]
            if (key !== rightKeys[index] && !Object.hasOwn(right, key)) return false
            if (!PatchWriter.equal(left[key], right[key])) return false
        }
        return true
    }

    private static isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === 'object' && value !== null && !Array.isArray(value)
    }
}
