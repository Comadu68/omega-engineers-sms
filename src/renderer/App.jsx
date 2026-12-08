import React, { useCallback, useEffect, useRef, useState } from 'react'
import { canAccessModule, getDefaultTabForRole } from './utils/permissions'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { LockScreenModal } from './components/LockScreenModal'
import { FirstRunSetup } from './pages/FirstRunSetup'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { JobCards } from './pages/JobCards'
import { Appointments } from './pages/Appointments'
import { Inventory } from './pages/Inventory'
import { Suppliers } from './pages/Suppliers'
import { Mechanics } from './pages/Mechanics'
import { Customers } from './pages/Customers'
import { Invoices } from './pages/Invoices'
import { Reports } from './pages/Reports'
import { Settings } from './pages/Settings'

export default function App() {
  const [isFirstRun, setIsFirstRun] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [isLocked, setIsLocked] = useState(false)

  // Security & backup alert banner state
  const [backupAlerts, setBackupAlerts] = useState(null)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [idleLockMinutes, setIdleLockMinutes] = useState(15)
  const [settingsFocusSection, setSettingsFocusSection] = useState(null)
  const autoExpandedSessionRef = useRef(false)
  const lastActivityRef = useRef(Date.now())

  // Cross-screen contextual state
  const [jobCardPrefill, setJobCardPrefill] = useState(null)
  const [selectedJobId, setSelectedJobId] = useState(null)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null)
  const [inventoryPrefillReceive, setInventoryPrefillReceive] = useState(null)
  const [appointmentModalTrigger, setAppointmentModalTrigger] = useState(0)

  const checkInitialStatus = async () => {
    try {
      const firstRun = await window.omega.auth.isFirstRun()
      setIsFirstRun(firstRun)
    } catch (err) {
      console.error('Failed to check first run:', err)
      setIsFirstRun(false)
    }
  }

  useEffect(() => {
    checkInitialStatus()
  }, [])

  const refreshAlertsAndSecurityConfig = useCallback(async () => {
    if (!currentUser) return
    try {
      if (window.omega?.backup?.getAlerts) {
        const alertData = await window.omega.backup.getAlerts()
        setBackupAlerts(alertData)
        if (
          currentUser.role === 'admin_owner' &&
          alertData?.criticalCount > 0 &&
          !autoExpandedSessionRef.current
        ) {
          autoExpandedSessionRef.current = true
          setAlertsOpen(true)
        }
      }
      if (window.omega?.settings?.get) {
        const rawMins = await window.omega.settings.get('idle_lock_minutes')
        const parsed = Number(rawMins)
        setIdleLockMinutes(Number.isFinite(parsed) && parsed >= 0 ? parsed : 15)
      }
    } catch (err) {
      if (String(err?.message || '').includes('SESSION_LOCKED')) {
        setIsLocked(true)
      }
    }
  }, [currentUser])

  useEffect(() => {
    if (!currentUser) {
      setBackupAlerts(null)
      setAlertsOpen(false)
      setIsLocked(false)
      autoExpandedSessionRef.current = false
      return
    }

    refreshAlertsAndSecurityConfig()

    let unsubscribe = null
    if (window.omega?.backup?.onAlertsUpdated) {
      unsubscribe = window.omega.backup.onAlertsUpdated(() => {
        refreshAlertsAndSecurityConfig()
      })
    }

    const periodicRefresh = setInterval(refreshAlertsAndSecurityConfig, 15 * 60 * 1000)

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe()
      clearInterval(periodicRefresh)
    }
  }, [currentUser?.id, currentUser?.role, refreshAlertsAndSecurityConfig])

  // Idle auto-lock tracker
  useEffect(() => {
    if (!currentUser || isLocked || !idleLockMinutes || idleLockMinutes <= 0) return

    lastActivityRef.current = Date.now()
    const markActivity = () => {
      lastActivityRef.current = Date.now()
    }

    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll']
    events.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }))

    const timeoutMs = idleLockMinutes * 60 * 1000
    const checker = setInterval(async () => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        try {
          if (window.omega?.auth?.lockSession) {
            await window.omega.auth.lockSession()
          }
          setIsLocked(true)
          setAlertsOpen(false)
        } catch (_) {}
      }
    }, 10000)

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, markActivity))
      clearInterval(checker)
    }
  }, [currentUser, isLocked, idleLockMinutes])

  const userRole = currentUser?.role || ''

  // Fallback if current activeTab is unauthorized for the logged-in user
  useEffect(() => {
    if (currentUser && !canAccessModule(currentUser.role, activeTab)) {
      setActiveTab(getDefaultTabForRole(currentUser.role))
    }
  }, [currentUser, activeTab])

  const handleLockScreen = async () => {
    try {
      if (window.omega?.auth?.lockSession) {
        await window.omega.auth.lockSession()
      }
      setAlertsOpen(false)
      setIsLocked(true)
    } catch (err) {
      console.error('Failed to lock screen:', err)
    }
  }

  const handleLogout = async () => {
    try {
      if (window.omega?.auth?.logout) {
        await window.omega.auth.logout()
      }
    } catch (err) {
      console.error('Failed to logout:', err)
    } finally {
      setIsLocked(false)
      setCurrentUser(null)
      setActiveTab('dashboard')
      setSelectedJobId(null)
      setSelectedInvoiceId(null)
      setJobCardPrefill(null)
    }
  }

  const handleNavigate = (tabId, params = {}) => {
    if (currentUser && !canAccessModule(currentUser.role, tabId)) {
      return
    }
    setActiveTab(tabId)
    if (params.selectedJobId) {
      setSelectedJobId(params.selectedJobId)
    }
    if (params.selectedInvoiceId) {
      setSelectedInvoiceId(params.selectedInvoiceId)
    }
    if (params.receiveItem) {
      setInventoryPrefillReceive(params.receiveItem)
    }
  }

  const handleOpenJobWithPrefill = (prefill) => {
    if (currentUser && !canAccessModule(currentUser.role, 'jobcards')) {
      return
    }
    setJobCardPrefill(prefill)
    setSelectedJobId(null)
    setActiveTab('jobcards')
  }

  const handleQuickAction = (actionType) => {
    if (actionType === 'new_job') {
      if (!canAccessModule(userRole, 'jobcards')) return
      setSelectedJobId(null)
      setJobCardPrefill({
        customerId: '',
        vehicleId: '',
        complaint: ''
      })
      setActiveTab('jobcards')
    } else if (actionType === 'new_appointment') {
      if (!canAccessModule(userRole, 'appointments')) return
      setActiveTab('appointments')
      setAppointmentModalTrigger((c) => c + 1)
    }
  }

  // 1. First run setup wizard if database is empty
  if (isFirstRun === null) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-main)' }}>
        <p style={{ color: 'var(--text-muted)' }}>Initializing Omega Engineers Desktop Application...</p>
      </div>
    )
  }

  if (isFirstRun) {
    return (
      <FirstRunSetup
        onSetupComplete={(user) => {
          setIsFirstRun(false)
          setCurrentUser(user)
          setActiveTab(getDefaultTabForRole(user?.role))
        }}
      />
    )
  }

  // 2. Login screen if not authenticated
  if (!currentUser) {
    return (
      <Login
        onLoginSuccess={(user) => {
          autoExpandedSessionRef.current = false
          setCurrentUser(user)
          setIsLocked(Boolean(user?.locked))
          setActiveTab(getDefaultTabForRole(user?.role))
        }}
      />
    )
  }

  // 3. Main App Layout & Screen Routing
  const getScreenTitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Dashboard Overview'
      case 'jobcards': return 'Digital Job Cards & Repair Tasks'
      case 'appointments': return 'Service Appointments & Capacity Calendar'
      case 'inventory': return 'Spare Parts Inventory & Stock Batches'
      case 'suppliers': return 'Spare Parts Suppliers & Vendor Directory'
      case 'mechanics': return 'Technicians & Workshop Workload Roster'
      case 'customers': return 'Customer & Vehicle Records'
      case 'invoices': return 'Billing, Invoices & Reminder Stickers'
      case 'reports': return 'Financial & Management Performance Reports'
      case 'settings': return 'System Settings & Maintenance'
      default: return 'Omega Engineers'
    }
  }

  const getScreenSubtitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Real-time operational summary of workshop activities'
      case 'jobcards': return 'Track repair stages, technician allocation, and FIFO parts consumption'
      case 'appointments': return 'Monthly calendar booking view with capacity control and slot conflict prevention'
      case 'inventory': return 'Batch-based stock receiving, low-stock threshold alerts, and valuation'
      case 'suppliers': return 'Maintain supplier contact records, credit/supply notes, and review purchase volume'
      case 'mechanics': return 'Technician availability, specialties, and active job assignments'
      case 'customers': return 'Owner records, registered vehicles, and service history'
      case 'invoices': return 'Itemized bills, partial/full payments, and printable service windshield stickers'
      case 'reports': return 'Daily revenue, FIFO parts COGS, expenses, and net profit analytics'
      case 'settings': return 'Workshop configuration, encrypted backups, disaster recovery, and staff security'
      default: return ''
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab)
          setSelectedJobId(null)
          setSelectedInvoiceId(null)
          setJobCardPrefill(null)
        }}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      <main className="main-area">
        <Topbar
          title={getScreenTitle()}
          subtitle={getScreenSubtitle()}
          onQuickAction={handleQuickAction}
          currentUser={currentUser}
          activeTab={activeTab}
          backupAlerts={backupAlerts}
          alertsOpen={alertsOpen}
          onToggleAlerts={() => setAlertsOpen((v) => !v)}
          onCloseAlerts={() => setAlertsOpen(false)}
          onRefreshAlerts={refreshAlertsAndSecurityConfig}
          onNavigateToSecuritySection={(sectionId) => {
            setSettingsFocusSection(sectionId || 'auto-backup')
            setActiveTab('settings')
          }}
          onLockScreen={handleLockScreen}
        />

        {!canAccessModule(userRole, activeTab) ? (
          <div style={{ textAlign: 'center', padding: '80px', color: 'var(--text-muted)' }}>
            <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-main)' }}>Access Restricted</h2>
            <p style={{ fontSize: '14px', maxWidth: '480px', margin: '0 auto' }}>
              Your user role (<strong>{userRole ? userRole.replace(/_/g, ' ') : 'Guest'}</strong>) does not have permission to view the <strong>{getScreenTitle()}</strong> module.
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <Dashboard
                onNavigate={handleNavigate}
                onOpenNewJob={handleOpenJobWithPrefill}
                onOpenNewAppointment={() => {
                  if (canAccessModule(userRole, 'appointments')) {
                    setActiveTab('appointments')
                    setAppointmentModalTrigger((c) => c + 1)
                  }
                }}
                currentUser={currentUser}
              />
            )}

            {activeTab === 'jobcards' && (
              <JobCards
                initialSelectedJobId={selectedJobId}
                onSelectJobId={setSelectedJobId}
                prefillData={jobCardPrefill}
                currentUser={currentUser}
                onNavigateToInvoice={(invId) => {
                  if (canAccessModule(userRole, 'invoices')) {
                    setSelectedInvoiceId(invId)
                    setActiveTab('invoices')
                  }
                }}
              />
            )}

            {activeTab === 'appointments' && (
              <Appointments
                onOpenJobCardWithDetails={handleOpenJobWithPrefill}
                currentUser={currentUser}
                openModalTrigger={appointmentModalTrigger}
              />
            )}

            {activeTab === 'inventory' && (
              <Inventory
                prefillReceiveItem={inventoryPrefillReceive}
                onClearPrefill={() => setInventoryPrefillReceive(null)}
              />
            )}

            {activeTab === 'suppliers' && (
              <Suppliers />
            )}

            {activeTab === 'mechanics' && (
              <Mechanics
                onNavigateToJob={(jId) => {
                  setSelectedJobId(jId)
                  setActiveTab('jobcards')
                }}
              />
            )}

            {activeTab === 'customers' && (
              <Customers
                onNavigateToJob={(jId) => {
                  setSelectedJobId(jId)
                  setActiveTab('jobcards')
                }}
              />
            )}

            {activeTab === 'invoices' && (
              <Invoices
                initialSelectedInvoiceId={selectedInvoiceId}
                onSelectInvoiceId={setSelectedInvoiceId}
              />
            )}

            {activeTab === 'reports' && (
              <Reports />
            )}

            {activeTab === 'settings' && (
              <Settings
                currentUser={currentUser}
                focusSection={settingsFocusSection}
                onFocusHandled={() => setSettingsFocusSection(null)}
                onSecurityStateChanged={refreshAlertsAndSecurityConfig}
                onDatabaseRestored={() => {
                  checkInitialStatus()
                  refreshAlertsAndSecurityConfig()
                  setActiveTab('dashboard')
                }}
              />
            )}
          </>
        )}
      </main>

      {isLocked && (
        <LockScreenModal
          user={currentUser}
          onUnlocked={() => {
            lastActivityRef.current = Date.now()
            setIsLocked(false)
            refreshAlertsAndSecurityConfig()
          }}
          onLogout={handleLogout}
        />
      )}
    </div>
  )
}
