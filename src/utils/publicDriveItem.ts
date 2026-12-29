import type { OdFolderChildren } from '../types'

type UnknownRecord = Record<string, any>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pickStrings(source: unknown, keys: string[]): UnknownRecord {
  const result: UnknownRecord = {}
  if (!isRecord(source)) return result
  for (const key of keys) {
    if (typeof source[key] === 'string') result[key] = source[key]
  }
  return result
}

function pickNumbers(source: unknown, keys: string[]): UnknownRecord {
  const result: UnknownRecord = {}
  if (!isRecord(source)) return result
  for (const key of keys) {
    if (typeof source[key] === 'number' && Number.isFinite(source[key])) result[key] = source[key]
  }
  return result
}

/** Return the HTTP status from an axios-style error without exposing its body. */
export function getDriveErrorStatus(error: unknown, fallback = 500): number {
  if (isRecord(error) && isRecord(error.response) && typeof error.response.status === 'number') {
    return error.response.status
  }
  return fallback
}

/** Log only a safe summary (never axios config/headers or Graph response bodies). */
export function logDriveError(context: string, error: unknown): void {
  const status = getDriveErrorStatus(error, 0) || 'unknown'
  const message = error instanceof Error ? error.message : 'Unknown error'
  console.error(`${context} (status: ${status}): ${message}`)
}

/**
 * Convert a Microsoft Graph driveItem into the minimal public shape used by the site.
 *
 * Microsoft Graph adds metadata such as `@odata.context` to every response. That URL
 * contains the owner's account identifier (often their email address), so responses
 * must never be forwarded to clients directly. Using an explicit allow-list also keeps
 * future Graph additions from silently leaking through this API.
 */
export function toPublicDriveItem(item: unknown): OdFolderChildren {
  const source = isRecord(item) ? item : {}
  const result: UnknownRecord = {}

  if (typeof source.id === 'string') result.id = source.id
  if (typeof source.name === 'string') result.name = source.name
  if (typeof source.size === 'number') result.size = source.size
  if (typeof source.lastModifiedDateTime === 'string') result.lastModifiedDateTime = source.lastModifiedDateTime

  if (isRecord(source.file)) {
    const file = pickStrings(source.file, ['mimeType'])
    const hashes = pickStrings(source.file.hashes, ['quickXorHash', 'sha1Hash', 'sha256Hash'])
    if (Object.keys(hashes).length > 0) file.hashes = hashes
    if (Object.keys(file).length > 0) result.file = file
  }

  if (isRecord(source.folder)) {
    const childCount = typeof source.folder.childCount === 'number' ? source.folder.childCount : 0
    result.folder = { childCount }
  }

  if (isRecord(source.image)) {
    const image = pickNumbers(source.image, ['width', 'height'])
    if (Object.keys(image).length > 0) result.image = image
  }

  if (isRecord(source.video)) {
    const video = pickNumbers(source.video, ['width', 'height'])
    if (Object.keys(video).length > 0) result.video = video
  }

  return result as OdFolderChildren
}

/**
 * Convert a Microsoft Graph search result into a public shape. Only the parent path is
 * kept from `parentReference`; drive IDs and other Graph metadata are not exposed.
 */
export function toPublicSearchResult(item: unknown): UnknownRecord {
  const source = isRecord(item) ? item : {}
  const result: UnknownRecord = { ...toPublicDriveItem(item) }

  if (isRecord(source.parentReference) && typeof source.parentReference.path === 'string') {
    result.parentReference = { path: source.parentReference.path }
  } else {
    result.parentReference = {}
  }

  return result
}
