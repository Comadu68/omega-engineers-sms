import React from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  Calendar,
  Package,
  Building2,
  Wrench,
  Car,
  Receipt,
  BarChart3,
  Settings,
  LogOut
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { canAccessModule } from '../utils/permissions'

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobcards', label: 'Job Cards', icon: ClipboardList },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'suppliers', label: 'Suppliers', icon: Building2 },
  { id: 'mechanics', label: 'Mechanics', icon: Wrench },
  { id: 'customers', label: 'Customers', icon: Car },
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
]

export const Sidebar = ({ activeTab, onSelectTab, currentUser, onLogout }) => {
  const getInitials = (name) => {
    if (!name) return 'OE'
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()
  }

  const formatRole = (role) => {
    if (!role) return ''
    return role
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  }

  const userRole = currentUser?.role || ''
  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessModule(userRole, item.id))

  return (
    <aside className="flex h-screen w-[236px] shrink-0 flex-col border-r border-white/6 bg-sidebar px-3.5 pt-5 pb-4 select-none no-print">
      <div className="mb-4 flex flex-col items-center justify-center border-b border-white/8 pb-5">
        <img
          src="/assets/logo/sidebar-logo.png"
          alt="Omega Engineers"
          className="max-h-[52px] max-w-[170px] object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
            if (e.currentTarget.nextSibling) {
              e.currentTarget.nextSibling.style.display = 'block'
            }
          }}
        />
        <div className="hidden text-center">
          <div className="text-[14px] font-bold tracking-[0.8px] text-white">OMEGA ENGINEERS</div>
          <div className="mt-0.5 text-[10px] tracking-[0.5px] text-sidebar-foreground">SERVICE STATION</div>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const IconComponent = item.icon
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={cn(
                'flex h-10 w-full items-center gap-3 rounded-[10px] px-4 text-left text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                isActive
                  ? 'bg-sidebar-active font-semibold text-sidebar-active-foreground'
                  : 'bg-transparent font-normal text-sidebar-foreground hover:bg-sidebar-hover hover:text-white'
              )}
            >
              <span className="inline-flex h-[18px] w-[18px] items-center justify-center">
                <IconComponent size={18} />
              </span>
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2.5 border-t border-white/8 pt-3.5">
        {currentUser && (
          <div className="flex items-center gap-2.5 rounded-[10px] bg-white/4 px-3 py-2">
            <Avatar className="h-[30px] w-[30px]">
              <AvatarFallback className="bg-primary text-[12px] font-semibold text-white">
                {getInitials(currentUser.displayName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="truncate text-[12px] font-semibold text-white">
                {currentUser.displayName}
              </div>
              <div className="text-[10px] capitalize text-sidebar-foreground">
                {formatRole(currentUser.role)}
              </div>
            </div>
          </div>
        )}
        <Button
          type="button"
          onClick={onLogout}
          className="h-[38px] w-full rounded-[10px] bg-[#C73838] text-[12px] font-semibold text-white hover:bg-[#A92626]"
        >
          <LogOut size={16} />
          <span>Logout</span>
        </Button>
      </div>
    </aside>
  )
}
