'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { ErrorData, InstitutionsData } from '@quiltt/core'
import { ConnectorsAPI, MIN_INSTITUTION_SEARCH_TERM_LENGTH } from '@quiltt/core'
import { useDebounce } from 'use-debounce'

import { getSDKAgent } from '@/utils'
import { version } from '@/version'

import { useQuilttSettings } from './useQuilttSettings'
import { useSession } from './useSession'

export type UseQuilttInstitutions = (
  connectorId: string,
  onErrorCallback?: (msg: string) => void
) => {
  searchTerm: string
  searchResults: InstitutionsData
  isSearching: boolean
  setSearchTerm: (term: string) => void
}

/**
 * Searches institutions for a Connector, with debounced input.
 *
 * @param connectorId - The Connector ID used for institution searches.
 * @param onErrorCallback - Optional callback invoked with a message when a search fails.
 */
export const useQuilttInstitutions: UseQuilttInstitutions = (connectorId, onErrorCallback) => {
  const { headers } = useQuilttSettings()
  const sdkAgent = useMemo(() => getSDKAgent(version), [])
  const connectorsAPI = useMemo(
    () => new ConnectorsAPI(connectorId, sdkAgent, headers),
    [connectorId, sdkAgent, headers]
  )
  const [session] = useSession()

  const [searchRequest, setSearchRequest] = useState({ term: '', id: 0 })
  const [debouncedRequest] = useDebounce(searchRequest, 350)
  const searchTerm = debouncedRequest.term
  const searchRequestId = debouncedRequest.id
  const [searchResults, setSearchResults] = useState<InstitutionsData>([])

  const [isSearching, setIsSearching] = useState(false)

  // Store callback in ref to maintain stable reference
  const onErrorCallbackRef = useRef(onErrorCallback)
  useEffect(() => {
    onErrorCallbackRef.current = onErrorCallback
  })

  // The request in flight, so rejecting a term can cancel it immediately
  // instead of waiting for the debounced effect to clean up.
  const inFlightController = useRef<AbortController | null>(null)

  /**
   * Start Search
   * This function is used to initiate a search for institutions based on the provided term with
   * a minimum length of 3 characters. Debouncing is applied to avoid excessive API calls.
   */
  const startSearch = useCallback((term: string) => {
    const isTooShort = term.trim().length < MIN_INSTITUTION_SEARCH_TERM_LENGTH

    if (isTooShort) {
      inFlightController.current?.abort()
      inFlightController.current = null
      setSearchResults([])
    }

    setIsSearching(!isTooShort)
    // Debounce a request id alongside the term. Clearing a short term and
    // retyping the previous one can leave the text unchanged — within the
    // debounce window the settled value never even sees the short term — so a
    // request that depended only on the text would never run again.
    setSearchRequest((current) => ({ term, id: current.id + 1 }))
  }, [])

  const handleError = useCallback((message: string) => {
    const errorMessage = message || 'Unknown error occurred while searching institutions'

    console.error('Quiltt Institutions Search Error:', errorMessage)
    if (onErrorCallbackRef.current) onErrorCallbackRef.current(errorMessage)
  }, [])

  /**
   * Run Search
   * This effect runs when a debounced request arrives with a term of at least
   * 3 characters. The request id makes it re-run even when the term is
   * unchanged, so retyping a rejected term restarts the search.
   */
  useEffect(() => {
    if (
      searchRequestId === 0 ||
      !session?.token ||
      !connectorId ||
      !searchTerm ||
      searchTerm.trim().length < MIN_INSTITUTION_SEARCH_TERM_LENGTH
    ) {
      return
    }

    const abortController = new AbortController()
    inFlightController.current = abortController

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
      .finally(() => {
        if (inFlightController.current === abortController) inFlightController.current = null
      })

    return () => {
      abortController.abort()
      if (inFlightController.current === abortController) inFlightController.current = null
    }
  }, [session?.token, connectorId, searchTerm, searchRequestId, connectorsAPI, handleError])

  return {
    searchTerm,
    searchResults,
    isSearching,
    setSearchTerm: startSearch,
  }
}
