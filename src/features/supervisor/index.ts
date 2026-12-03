// Public interface of the supervisor dashboard (layout D: menu, summary, queue, today).
export { QueueTable } from './components/QueueTable';
export { SummaryCards } from './components/SummaryCards';
export { SupervisorNav } from './components/SupervisorNav';
export { SupervisorShell } from './components/SupervisorShell';
export { SIDEBAR_COOKIE, isSidebarCollapsed } from './sidebar';
export { TodayTable } from './components/TodayTable';
export {
  buildDashboard,
  type Dashboard,
  type DashboardRow,
  type DashboardSummary,
} from './dashboard';
export { getDashboard } from './queries';
