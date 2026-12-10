'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { ErrorData, InstitutionsData } from '@quiltt/core'
import { ConnectorsAPI } from '@quiltt/core'
import { useDebounce } from 'use-debounce'

import { getSDKAgent } from '@/utils'
import { version } from '@/version'

import { useQuilttSettings } from './useQuilttSettings'
import { useSession } from './useSession'

// The API rejects terms shorter than three characters.
const MIN_SEARCH_TERM_LENGTH = 3

export type UseQuilttInstitutions = (
  connectorId: string,
  onErrorCallback?: (msg: string) => void
) => {
  searchTerm: string
  searchResults: InstitutionsData
  isSearching: boolean
  setSearchTerm: (term: string) => void
}

export const useQuilttInstitutions: UseQuilttInstitutions = (connectorId, onErrorCallback) => {
  const { headers } = useQuilttSettings()
  const sdkAgent = useMemo(() => getSDKAgent(version), [])
  const connectorsAPI = useMemo(
    () => new ConnectorsAPI(connectorId, sdkAgent, headers),
    [connectorId, sdkAgent, headers]
  )
  const [session] = useSession()

  const [searchTermInput, setSearchTermInput] = useState('')
  const [searchTerm] = useDebounce(searchTermInput, 350)
  const [searchResults, setSearchResults] = useState<InstitutionsData>([])

  const [isSearching, setIsSearching] = useState(false)

  // Store callback in ref to maintain stable reference
  const onErrorCallbackRef = useRef(onErrorCallback)
  useEffect(() => {
    onErrorCallbackRef.current = onErrorCallback
  })

  /**
   * Start Search
   * This function is used to initiate a search for institutions based on the provided term with
   * a minimum length of 3 characters. Debouncing is applied to avoid excessive API calls.
   */
  const startSearch = useCallback((term: string) => {
    if (term.trim().length < MIN_SEARCH_TERM_LENGTH) {
      setSearchResults([])
      setIsSearching(false)
      return
    }

    setIsSearching(true)
    setSearchTermInput(term)
  }, [])

  const handleError = useCallback((message: string) => {
    const errorMessage = message || 'Unknown error occurred while searching institutions'

    console.error('Quiltt Institutions Search Error:', errorMessage)
    if (onErrorCallbackRef.current) onErrorCallbackRef.current(errorMessage)
  }, [])

  /**
   * Run Search
   * This effect will run when the searchTerm changes and is at least 3 characters long.
   */
  useEffect(() => {
    if (
      !session?.token ||
      !connectorId ||
      !searchTerm ||
      searchTerm.trim().length < MIN_SEARCH_TERM_LENGTH
    ) {
      return
    }

    const abortController = new AbortController()

    connectorsAPI
      .searchInstitutions(session?.token, connectorId, searchTerm, abortController.signal)
      .then((response) => {
        if (!abortController.signal.aborted) {
          if (response.status === 200) {
            // A 200 must carry an array; null/empty body is an error, not "no results".
            if (Array.isArray(response.data)) {
              setSearchResults(response.data)
            } else {
              handleError('Failed to fetch institutions')
            }
          } else {
            handleError((response.data as ErrorData)?.message || 'Failed to fetch institutions')
          }
          setIsSearching(false)
        }
      })
      .catch((error) => {
        if (!abortController.signal.aborted) {
          handleError(error?.message)
          setIsSearching(false)
        }
      })

    return () => abortController.abort()
  }, [session?.token, connectorId, searchTerm, connectorsAPI, handleError])

  return {
    searchTerm,
    searchResults,
    isSearching,
    setSearchTerm: startSearch,
  }
}
