import type { ReactNode } from 'react';
import { Construction } from 'lucide-react';
import { Card } from './ui/Card';
import { EmptyState } from './ui/EmptyState';

export interface UnderConstructionProps {
  /** Mô tả ngắn chức năng sẽ có */
  description?: ReactNode;
  action?: ReactNode;
}

/** Khối giữ chỗ cho trang chưa hoàn thiện. */
export function UnderConstruction({ description = 'Trang này đang được xây dựng và sẽ sớm có mặt.', action }: UnderConstructionProps) {
  return (
    <Card flush>
      <EmptyState icon={<Construction />} title="Đang phát triển" description={description} action={action} size="lg" />
    </Card>
  );
}
