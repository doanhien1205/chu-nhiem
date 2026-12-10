import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { LoadingBlock } from './components/ui/Spinner';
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

/** Đường dẫn các trang (khớp docs/DESIGN.md mục 5 và 9.6). */
export const PATHS = {
  login: '/dang-nhap',
  dashboard: '/',
  students: '/hoc-sinh',
  student: (id: number | string) => `/hoc-sinh/${id}`,
  seating: '/so-do-lop',
  scores: '/diem',
  violations: '/vi-pham',
  attendance: '/chuyen-can',
  conduct: '/ren-luyen',
  summary: '/tong-hop',
  alerts: '/canh-bao',
  fund: '/quy-lop',
  journal: '/so-chu-nhiem',
  messages: '/tin-nhan',
  settings: '/cai-dat',
  /** Cổng phụ huynh – render bởi `portal/PortalApp` (không qua AppShell/AuthGate) */
  portal: '/phu-huynh',
} as const;

// Các trang mở rộng (mục 9) nạp trễ: tách chunk riêng (sơ đồ 3D kéo theo three.js), không làm nặng bundle chính.
const SeatingPage = lazy(() => import('./pages/SeatingPage').then((m) => ({ default: m.SeatingPage })));
const FundPage = lazy(() => import('./pages/FundPage').then((m) => ({ default: m.FundPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));

/** Bọc trang nạp trễ với chỉ báo tải. */
function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingBlock label="Đang tải trang…" />}>{children}</Suspense>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path={PATHS.login} element={<LoginPage />} />
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="hoc-sinh" element={<StudentsPage />} />
        <Route path="hoc-sinh/:id" element={<StudentDetailPage />} />
        <Route
          path="so-do-lop"
          element={
            <Lazy>
              <SeatingPage />
            </Lazy>
          }
        />
        <Route path="diem" element={<ScoresPage />} />
        <Route path="vi-pham" element={<ViolationsPage />} />
        <Route path="chuyen-can" element={<AttendancePage />} />
        <Route path="ren-luyen" element={<ConductPage />} />
        <Route path="tong-hop" element={<SummaryPage />} />
        <Route path="canh-bao" element={<AlertsPage />} />
        <Route
          path="quy-lop"
          element={
            <Lazy>
              <FundPage />
            </Lazy>
          }
        />
        <Route
          path="so-chu-nhiem"
          element={
            <Lazy>
              <JournalPage />
            </Lazy>
          }
        />
        <Route path="tin-nhan" element={<MessagesPage />} />
        <Route path="cai-dat" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
