import { Bell, CalendarX2, MessageCircle, ShieldAlert, Users } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { Dashboard } from '../../../shared/types';
import { ALERT_SEVERITY_LABEL } from '../../../shared/labels';
import { StatCard } from '../../components/ui/Card';

export function DashboardStats({ data }: { data: Dashboard }) {
  const navigate = useNavigate();
  const { danger, warning, info } = data.alerts;
  const alertTotal = danger + warning + info;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <StatCard label="Sĩ số" value={data.studentCount} icon={<Users />} hint="Học sinh đang học" onClick={() => navigate('/hoc-sinh')} />
      <StatCard
        label="Cảnh báo"
        value={alertTotal}
        tone={danger > 0 ? 'danger' : warning > 0 ? 'warning' : alertTotal > 0 ? 'info' : 'success'}
        icon={<Bell />}
        hint={
          alertTotal === 0
            ? 'Không có cảnh báo chưa xử lý'
            : `${danger} ${ALERT_SEVERITY_LABEL.danger.toLowerCase()} · ${warning} ${ALERT_SEVERITY_LABEL.warning.toLowerCase()} · ${info} ${ALERT_SEVERITY_LABEL.info.toLowerCase()}`
        }
        onClick={() => navigate('/canh-bao')}
      />
      <StatCard
        label="Vi phạm tuần này"
        value={data.violationsThisWeek}
        tone={data.violationsThisWeek > 0 ? 'warning' : 'neutral'}
        icon={<ShieldAlert />}
        hint="Lượt vi phạm nội quy"
        onClick={() => navigate('/vi-pham')}
      />
      <StatCard
        label="Nghỉ hôm nay"
        value={data.absencesToday}
        tone={data.absencesToday > 0 ? 'info' : 'neutral'}
        icon={<CalendarX2 />}
        hint="Buổi vắng đã điểm danh"
        onClick={() => navigate('/chuyen-can')}
      />
      <StatCard
        label="Tin chờ gửi"
        value={data.pendingMessages}
        tone={data.pendingMessages > 0 ? 'brand' : 'neutral'}
        icon={<MessageCircle />}
        hint="Chờ gửi thủ công qua Zalo"
        onClick={() => navigate('/tin-nhan')}
      />
    </div>
  );
}
