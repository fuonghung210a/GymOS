import { Navigate, Route, Routes } from 'react-router';
import { SubNav } from '@/components/SubNav';
import { PageHeader } from '@/components/ui';
import { FindingsView } from './FindingsView';
import { WeekView } from './WeekView';

const VIEWS = [
  ['/insights', 'Tổng quan'],
  ['/insights/week', 'Tổng kết tuần'],
] as const;

export const InsightsPage = () => (
  <>
    <PageHeader title="Nhận xét" sub="Từ nhật ký của bạn, tính ngay trên máy" />
    <SubNav label="Các màn của Nhận xét" items={VIEWS} />
    <Routes>
      <Route index element={<FindingsView />} />
      <Route path="week" element={<WeekView />} />
      <Route path="*" element={<Navigate to="/insights" replace />} />
    </Routes>
  </>
);
