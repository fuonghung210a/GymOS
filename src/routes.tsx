import type { ComponentType } from 'react';
import type { IconName } from '@/components/Icon';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { EconomicsPage } from '@/features/economics/EconomicsPage';
import { InsightsPage } from '@/features/insights/InsightsPage';
import { NutritionPage } from '@/features/nutrition/NutritionPage';
import { RecoveryPage } from '@/features/recovery/RecoveryPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { SupplementsPage } from '@/features/supplements/SupplementsPage';
import { TrainingPage } from '@/features/training/TrainingPage';

interface AppRoute {
  path: string;
  /** Trang có màn con, ví dụ /recovery/sleep; trang tự chia tiếp. */
  nested?: boolean;
  label: string;
  /** Tên ngắn cho thanh dưới trên điện thoại. */
  short?: string;
  icon: IconName;
  section: Section;
  Page: ComponentType;
  /** Hiện ở thanh dưới trên mobile; các trang còn lại nằm trong mục "Thêm". */
  tab?: boolean;
}

export const SECTIONS = ['Ghi hằng ngày', 'Xem lại'] as const;
type Section = (typeof SECTIONS)[number];

/** Thêm trang mới: thêm một dòng ở đây, menu và router tự cập nhật. */
export const routes: AppRoute[] = [
  {
    path: '/',
    label: 'Hôm nay',
    icon: 'calendar',
    section: 'Ghi hằng ngày',
    Page: DashboardPage,
    tab: true,
  },
  {
    path: '/training',
    label: 'Tập luyện',
    short: 'Tập',
    icon: 'dumbbell',
    section: 'Ghi hằng ngày',
    Page: TrainingPage,
    tab: true,
  },
  {
    path: '/nutrition',
    label: 'Dinh dưỡng',
    short: 'Ăn uống',
    icon: 'food',
    section: 'Ghi hằng ngày',
    Page: NutritionPage,
    tab: true,
  },
  {
    path: '/recovery',
    nested: true,
    label: 'Phục hồi',
    icon: 'moon',
    section: 'Ghi hằng ngày',
    Page: RecoveryPage,
  },
  {
    path: '/supplements',
    label: 'Supplements',
    icon: 'pill',
    section: 'Ghi hằng ngày',
    Page: SupplementsPage,
  },
  {
    path: '/analytics',
    label: 'Phân tích cơ',
    icon: 'chart',
    section: 'Xem lại',
    Page: AnalyticsPage,
  },
  {
    path: '/economics',
    label: 'Tiền ăn',
    icon: 'wallet',
    section: 'Xem lại',
    Page: EconomicsPage,
  },
  {
    path: '/insights',
    nested: true,
    label: 'Nhận xét',
    icon: 'bot',
    section: 'Xem lại',
    Page: InsightsPage,
  },
  { path: '/settings', label: 'Cài đặt', icon: 'settings', section: 'Xem lại', Page: SettingsPage },
];

/** Địa chỉ đang mở có thuộc trang này không, kể cả màn con. */
export const isOn = (route: AppRoute, pathname: string) =>
  pathname === route.path || Boolean(route.nested && pathname.startsWith(`${route.path}/`));
