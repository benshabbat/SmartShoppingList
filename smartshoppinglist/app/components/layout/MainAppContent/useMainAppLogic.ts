/**
 * Main App Logic Hook
 * Handles all business logic for the main app content
 */

import { useCallback, useMemo } from 'react'
import { useGlobalShopping } from '../../../contexts/GlobalShoppingContext'
import { useAuth } from '../../../hooks'
import { useShoppingDataStore } from '../../../stores/data/shoppingDataStore'

export const useMainAppLogic = () => {
  const { loading, user, isGuest } = useAuth()
  const {
    showTutorial,
    showSuccess,
    showError,
    showInfo,
    items,
    shouldShowGuestExplanation
  } = useGlobalShopping()

  // Computed values
  const isAuthenticated = useMemo(() => !!user, [user])
  
  const appState = useMemo(() => ({
    isLoading: loading,
    isAuthenticated,
    isGuest,
    showTutorial
  }), [loading, isAuthenticated, isGuest, showTutorial])

  // Guest data detection - items created locally (before login) live in the
  // shopping data store with a 'guest-' / 'offline-' id prefix
  const hasGuestData = useCallback(() => {
    return useShoppingDataStore
      .getState()
      .items.some((item) => item.id.startsWith('guest-') || item.id.startsWith('offline-'))
  }, [])

  // Guest data import - migration to the account happens automatically on login
  // (see shoppingDataStore.initializeStore), so this just informs the user
  const handleGuestDataImport = useCallback(() => {
    if (!hasGuestData()) {
      showInfo('אין נתוני אורח לייבוא')
      return
    }
    showInfo('הפריטים שלך יועברו לחשבון באופן אוטומטי בעת ההתחברות')
  }, [hasGuestData, showInfo])

  // Login success handler
  const handleLoginSuccess = useCallback(() => {
    if (hasGuestData()) {
      showSuccess('התחברת בהצלחה! הפריטים ששמרת כאורח מועברים לחשבון שלך')
    } else {
      showSuccess('התחברת בהצלחה!')
    }
  }, [hasGuestData, showSuccess])

  // Handle app errors
  const handleAppError = useCallback((error: Error) => {
    console.error('App error:', error)
    showError('אירעה שגיאה באפליקציה')
  }, [showError])

  // Check if we should show guest notification
  const shouldShowGuestNotification = useMemo(() => {
    return isGuest && items.length > 0 && shouldShowGuestExplanation
  }, [isGuest, items.length, shouldShowGuestExplanation])

  // Render state determination
  const renderState = useMemo((): 'loading' | 'login' | 'main' => {
    if (loading) return 'loading'
    if (!isAuthenticated && !isGuest) return 'login'
    return 'main'
  }, [loading, isAuthenticated, isGuest])

  return {
    // State
    appState,
    renderState,
    shouldShowGuestNotification,

    // Computed values
    isAuthenticated,
    isGuest,
    hasGuestData: hasGuestData(),
    
    // Event handlers
    handleGuestDataImport,
    handleLoginSuccess,
    handleAppError,
    
    // Utilities
    user
  }
}
