import { Route, Routes } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import {
  AlertsPage,
  AttendancePage,
  ConductPage,
  DashboardPage,
  LoginPage,
  MessagesPage,
  NotFoundPage,
  ScoresPage,
  SettingsPage,
  StudentDetailPage,
  StudentsPage,
  SummaryPage,
  ViolationsPage,
} from './pages';

/** Đường dẫn các trang (khớp docs/DESIGN.md mục 5). */
export const PATHS = {
  login: '/dang-nhap',
  dashboard: '/',
  students: '/hoc-sinh',
  student: (id: number | string) => `/hoc-sinh/${id}`,
  scores: '/diem',
  violations: '/vi-pham',
  attendance: '/chuyen-can',
  conduct: '/ren-luyen',
  summary: '/tong-hop',
  alerts: '/canh-bao',
  messages: '/tin-nhan',
  settings: '/cai-dat',
} as const;

export function AppRoutes() {
  return (
    <Routes>
      <Route path={PATHS.login} element={<LoginPage />} />
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="hoc-sinh" element={<StudentsPage />} />
        <Route path="hoc-sinh/:id" element={<StudentDetailPage />} />
        <Route path="diem" element={<ScoresPage />} />
        <Route path="vi-pham" element={<ViolationsPage />} />
        <Route path="chuyen-can" element={<AttendancePage />} />
        <Route path="ren-luyen" element={<ConductPage />} />
        <Route path="tong-hop" element={<SummaryPage />} />
        <Route path="canh-bao" element={<AlertsPage />} />
        <Route path="tin-nhan" element={<MessagesPage />} />
        <Route path="cai-dat" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
