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
    // Store the term even when it is rejected: leaving a longer term in place
    // keeps the debounced value unchanged, so retyping it would not re-run the
    // effect and the search would never restart.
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
  }, [session?.token, connectorId, searchTerm, connectorsAPI, handleError])

  return {
    searchTerm,
    searchResults,
    isSearching,
    setSearchTerm: startSearch,
  }
}
