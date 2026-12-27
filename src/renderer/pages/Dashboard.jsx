import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { canAccessModule } from '../utils/permissions'
import { canPerformAction } from '../utils/actionPermissions'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, KpiCard } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

export const Dashboard = ({ onNavigate, onOpenNewJob, currentUser }) => {
  const userRole = currentUser?.role || ''
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    todayJobs: 0,
    pendingJobs: 0,
    inProgressJobs: 0,
    completedToday: 0,
    upcomingAppointments: 0,
    cancelledJobs: 0
  })
  const [recentJobs, setRecentJobs] = useState([])
  const [lowStockItems, setLowStockItems] = useState([])
  const [todayAppointments, setTodayAppointments] = useState([])
  const [mechanics, setMechanics] = useState([])

  const loadDashboardData = async () => {
    try {
      setLoading(true)
      const todayStr = new Date().toISOString().slice(0, 10)

      const [allJobs, appts, , allItems, allMechanics] = await Promise.all([
        window.omega.jobs.list(),
        window.omega.appointments.list({ startDate: todayStr }),
        window.omega.inventory.getSummary(),
        window.omega.inventory.list({ lowStockOnly: true }),
        window.omega.mechanics.list()
      ])

      const todayJobsList = allJobs.filter((j) => (j.openedAt || '').startsWith(todayStr))
      const pendingCount = allJobs.filter((j) => j.status === 'pending').length
      const inProgressCount = allJobs.filter((j) => j.status === 'in_progress').length
      const completedTodayCount = allJobs.filter(
        (j) => j.status === 'completed' && (j.completedAt || '').startsWith(todayStr)
      ).length
      const cancelledCount = allJobs.filter((j) => j.status === 'cancelled').length

      setStats({
        todayJobs: todayJobsList.length,
        pendingJobs: pendingCount,
        inProgressJobs: inProgressCount,
        completedToday: completedTodayCount,
        upcomingAppointments: appts.filter((a) => a.status === 'scheduled').length,
        cancelledJobs: cancelledCount
      })

      setRecentJobs(allJobs.slice(0, 5))
      setLowStockItems(allItems.slice(0, 5))
      setTodayAppointments(appts.filter((a) => (a.appointmentDate || '').startsWith(todayStr)))
      setMechanics(allMechanics.filter((m) => m.isActive === 1))
    } catch (err) {
      console.error('Error loading dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboardData()
  }, [])

  const renderStatVal = (v) => (loading ? <Skeleton className="h-7 w-12" /> : v)

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* KPI Cards Row */}
      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <KpiCard
          label="Today's Jobs"
          value={renderStatVal(stats.todayJobs)}
          subtext="Opened today"
          accent="primary"
        />
        <KpiCard
          label="Pending Jobs"
          value={renderStatVal(stats.pendingJobs)}
          subtext="Awaiting service"
          accent="warning"
        />
        <KpiCard
          label="In Progress"
          value={renderStatVal(stats.inProgressJobs)}
          subtext="Currently on lift/bay"
          accent="info"
        />
        <KpiCard
          label="Completed Today"
          value={renderStatVal(stats.completedToday)}
          subtext="Ready / invoiced"
          accent="success"
        />
        <KpiCard
          label="Upcoming Bookings"
          value={renderStatVal(stats.upcomingAppointments)}
          subtext="Scheduled appointments"
          accent="purple"
        />
        <KpiCard
          label="Cancelled Jobs"
          value={renderStatVal(stats.cancelledJobs)}
          subtext="All time cancelled"
          accent="danger"
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* Left Column */}
        <div className="space-y-5">
          {/* Recent Job Cards */}
          <Card>
            <CardHeader>
              <CardTitle>Recent Job Cards</CardTitle>
              <Button size="sm" variant="secondary" onClick={() => onNavigate('jobcards')}>
                <span>View All</span>
                <ArrowRight size={13} />
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentJobs.length === 0 ? (
                <p className="m-0 px-5 py-6 text-[13px] text-muted-foreground">
                  No active job cards found. Click &quot;+ New Job Card&quot; to create one.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Job ID</TableHead>
                        <TableHead>Customer &amp; Vehicle</TableHead>
                        <TableHead>Mechanic</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentJobs.map((j) => (
                        <TableRow key={j.id}>
                          <TableCell className="font-bold">{j.jobNo}</TableCell>
                          <TableCell>
                            <div className="font-semibold">{j.customerName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {j.registrationNo} • {j.vehicleModel}
                            </div>
                          </TableCell>
                          <TableCell>
                            {j.mechanicName || <span className="text-text-light">Unassigned</span>}
                          </TableCell>
                          <TableCell>
                            <Badge status={j.status} />
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => onNavigate('jobcards', { selectedJobId: j.id })}
                            >
                              Open
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Low Stock Alerts */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-warning" />
                <span>Low-Stock Inventory Alerts</span>
              </CardTitle>
              {canAccessModule(userRole, 'inventory') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('inventory')}>
                  <span>Manage Stock</span>
                  <ArrowRight size={13} />
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              {lowStockItems.length === 0 ? (
                <p className="m-0 flex items-center gap-1.5 px-5 py-6 text-[13px] text-success">
                  <CheckCircle2 size={15} className="text-success" />
                  <span>All inventory items are adequately stocked above reorder thresholds.</span>
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Part / Item</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead>In Stock</TableHead>
                        <TableHead>Min Level</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lowStockItems.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-semibold">{item.name}</TableCell>
                          <TableCell className="text-muted-foreground">{item.sku}</TableCell>
                          <TableCell className="font-bold text-danger">
                            {item.totalStock} units
                          </TableCell>
                          <TableCell>{item.minimumStockLevel} units</TableCell>
                          <TableCell>
                            {canAccessModule(userRole, 'inventory') && (
                              <Button
                                size="sm"
                                onClick={() => onNavigate('inventory', { receiveItem: item })}
                              >
                                <Plus size={13} />
                                <span>Receive Batch</span>
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-5">
          {/* Today's Appointments */}
          <Card>
            <CardHeader>
              <CardTitle>Today&apos;s Appointments</CardTitle>
              {canAccessModule(userRole, 'appointments') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('appointments')}>
                  <span>Calendar</span>
                  <ArrowRight size={13} />
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {todayAppointments.length === 0 ? (
                <p className="m-0 py-2 text-[13px] text-muted-foreground">
                  No appointments booked for today.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {todayAppointments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-background px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary">
                          <Clock size={13} />
                          <span>{a.startTime}</span>
                        </div>
                        <div className="mt-0.5 text-[13px] font-semibold text-foreground">
                          {a.customerName} ({a.registrationNo})
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {a.serviceReason}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge status={a.status} />
                        {a.status === 'scheduled' && canPerformAction(currentUser, 'jobs.create') && (
                          <div className="mt-1.5">
                            <Button
                              size="xs"
                              onClick={() => onOpenNewJob({
                                customerId: a.customerId,
                                vehicleId: a.vehicleId,
                                appointmentId: a.id,
                                complaint: a.serviceReason
                              })}
                            >
                              <span>Open Job Card</span>
                              <ArrowRight size={12} />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Mechanics Panel */}
          <Card>
            <CardHeader>
              <CardTitle>Mechanic Roster &amp; Workload</CardTitle>
              {canAccessModule(userRole, 'mechanics') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('mechanics')}>
                  <span>View Roster</span>
                  <ArrowRight size={13} />
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {mechanics.length === 0 ? (
                <p className="m-0 text-[13px] text-muted-foreground">
                  No active mechanics registered.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {mechanics.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-border-subtle bg-background px-3 py-2"
                    >
                      <div>
                        <div className="text-[13px] font-semibold text-foreground">{m.name}</div>
                        <div className="text-[11px] text-muted-foreground">{m.specialty}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                            m.activeWorkload > 0
                              ? 'bg-accent text-primary'
                              : 'bg-[#E5E7EB] text-[#4B5563]'
                          )}
                        >
                          {m.activeWorkload} {m.activeWorkload === 1 ? 'job' : 'jobs'}
                        </span>
                        <Badge status={m.availabilityStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
