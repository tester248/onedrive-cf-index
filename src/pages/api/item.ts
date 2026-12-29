import axios from 'redaxios'

import { getAccessToken } from '.'
import apiConfig from '../../../config/api.config'
import { getDriveErrorStatus, logDriveError } from '../../utils/publicDriveItem'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'edge'

export default async function handler(req: NextRequest): Promise<Response> {
  // Get access token from storage
  const accessToken = await getAccessToken()

  // Get item details (specifically, its path) by its unique ID in OneDrive
  const { id = '' } = Object.fromEntries(req.nextUrl.searchParams)

  // TODO: Set edge function caching for faster load times

  if (typeof id === 'string') {
    // Personal OneDrive item IDs look like `<alphanumeric>!<digits>`, while some
    // business IDs are plain alphanumeric strings.
    const idPattern = /^[a-zA-Z0-9!_-]+$/
    if (!idPattern.test(id)) {
      // ID contains characters other than letters, numbers, `!`, `_`, and `-`
      return new Response(JSON.stringify({ error: 'Invalid driveItem ID.' }), { status: 400 })
    }

    const itemApi = `${apiConfig.driveApi}/items/${encodeURIComponent(id)}`
    try {
      const { data } = await axios.get(itemApi, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params: {
          select: 'id,name,parentReference',
        },
      })
      // Never return Graph's raw response: it includes `@odata.context`, which contains
      // the account email/UPN. Return only the fields required by the search modal.
      const parentPath =
        data?.parentReference && typeof data.parentReference.path === 'string' ? data.parentReference.path : ''
      return NextResponse.json(
        {
          id: data?.id,
          name: data?.name,
          parentReference: { path: parentPath },
        },
        {
          headers: {
            'Cache-Control': apiConfig.cacheControlHeader,
          },
        }
      )
    } catch (error: any) {
      logDriveError('Failed to resolve drive item by ID', error)
      const status = getDriveErrorStatus(error)
      return new Response(JSON.stringify({ error: status === 404 ? 'Item not found.' : 'Internal server error.' }), {
        status,
      })
    }
  } else {
    return new Response(JSON.stringify({ error: 'Invalid driveItem ID.' }), { status: 400 })
  }
}
