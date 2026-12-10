/**
 * Dòng thời gian của học sinh: gộp tin nhắn, nhật ký liên lạc, vi phạm, khen thưởng, nghỉ học, nộp tiền,
 * đơn xin phép, check-in, rèn luyện, đổi chỗ (activity_log entity `seating`) – mới nhất trước.
 * Xem docs/DESIGN.md mục 9.3.
 */
import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import {
  activityLog,
  attendance,
  checkins,
  commendations,
  conductAssessments,
  contactLogs,
  fundItems,
  fundPayments,
  guardians,
  leaveRequests,
  messageTemplates,
  messages,
  violations,
} from '../db/schema';
import { addDays, formatDateVN } from '../../shared/dates';
import {
  ATTENDANCE_KIND_LABEL,
  CHECKIN_SOURCE_LABEL,
  COMMENDATION_KIND_LABEL,
  CONTACT_CHANNEL_LABEL,
  CONTACT_DIRECTION_LABEL,
  LEAVE_SESSIONS_LABEL,
  LEAVE_STATUS_LABEL,
  LEVEL4_LABEL,
  MEASURE_LABEL,
  MESSAGE_STATUS_LABEL,
  formatVND,
} from '../../shared/labels';
import type { AlertSeverity, TimelineItem, TimelineKind } from '../../shared/types';

export const TIMELINE_KINDS: readonly TimelineKind[] = [
  'message',
  'contact',
  'violation',
  'commendation',
  'attendance',
  'payment',
  'leave',
  'checkin',
  'activity',
  'conduct',
  'seat',
];

/** Mặc định không gộp nhật ký hoạt động chung (`activity`) vì trùng với các nguồn khác; chỉ lấy khi `kinds` yêu cầu */
export const TIMELINE_DEFAULT_KINDS: readonly TimelineKind[] = TIMELINE_KINDS.filter((k) => k !== 'activity');

export function isTimelineKind(v: string): v is TimelineKind {
  return (TIMELINE_KINDS as readonly string[]).includes(v);
}

export interface TimelineFilters {
  from?: string;
  to?: string;
  kinds?: readonly TimelineKind[];
}

/** 'YYYY-MM-DD' → 'YYYY-MM-DDT00:00:00'; thời điểm ISO giữ nguyên */
function toAt(v: string): string {
  return v.length === 10 ? `${v}T00:00:00` : v;
}

/** 100 ký tự đầu (một dòng) */
function excerpt(s: string, n = 100): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > n ? flat.slice(0, n - 1).trimEnd() + '…' : flat;
}

function item(kind: TimelineKind, id: number, at: string, title: string, detail: string, severity: AlertSeverity | null, link: string | null): TimelineItem {
  return { id: `${kind}-${id}`, at: toAt(at), kind, title, detail, severity, link };
}

const SEMESTER_LABEL: Record<number, string> = { 0: 'rèn luyện trong hè', 1: 'học kì I', 2: 'học kì II' };

/** Dòng thời gian của học sinh (mới nhất trước), lọc theo khoảng ngày và loại */
export function studentTimeline(db: DbOrTx, studentId: number, f: TimelineFilters = {}): TimelineItem[] {
  const kinds = new Set<TimelineKind>(f.kinds?.length ? f.kinds : TIMELINE_DEFAULT_KINDS);
  const want = (k: TimelineKind) => kinds.has(k);
  const out: TimelineItem[] = [];

  if (want('message')) {
    const templateNames = new Map(
      db
        .select({ key: messageTemplates.key, name: messageTemplates.name })
        .from(messageTemplates)
        .all()
        .map((t) => [t.key, t.name] as const),
    );
    for (const m of db.select().from(messages).where(eq(messages.studentId, studentId)).all()) {
      const tplName = m.templateKey ? (templateNames.get(m.templateKey) ?? m.templateKey) : 'Tin tự soạn';
      const status = MESSAGE_STATUS_LABEL[m.status];
      const who = m.recipientName ? ` → ${m.recipientName}` : '';
      out.push(
        item(
          'message',
          m.id,
          m.sentAt ?? m.createdAt,
          `Gửi tin Zalo: ${tplName}`,
          `${excerpt(m.body)}${who} (${status}${m.error ? `: ${m.error}` : ''})`,
          m.status === 'failed' ? 'danger' : null,
          '/tin-nhan',
        ),
      );
    }
  }

  if (want('contact')) {
    const rows = db
      .select({ c: contactLogs, guardianName: guardians.name })
      .from(contactLogs)
      .leftJoin(guardians, eq(guardians.id, contactLogs.guardianId))
      .where(eq(contactLogs.studentId, studentId))
      .all();
    for (const { c, guardianName } of rows) {
      const title = `${CONTACT_CHANNEL_LABEL[c.channel]}: ${c.subject || CONTACT_DIRECTION_LABEL[c.direction]}`;
      const parts = [excerpt(c.content)];
      if (guardianName) parts.push(`PH: ${guardianName}`);
      if (c.outcome) parts.push(`Kết quả: ${excerpt(c.outcome, 80)}`);
      if (c.followUpDate) parts.push(`Theo dõi: ${formatDateVN(c.followUpDate)}`);
      out.push(item('contact', c.id, c.date, title, parts.join(' · '), null, `/hoc-sinh/${studentId}?tab=lien-lac`));
    }
  }

  if (want('violation')) {
    for (const v of db.select().from(violations).where(eq(violations.studentId, studentId)).all()) {
      const parts: string[] = [];
      if (v.description) parts.push(excerpt(v.description));
      if (v.points) parts.push(`-${v.points} điểm`);
      if (v.measure) parts.push(MEASURE_LABEL[v.measure]);
      const severity: AlertSeverity | null = v.severity === 'nang' ? 'danger' : v.severity === 'vua' ? 'warning' : null;
      out.push(item('violation', v.id, v.date, `Vi phạm: ${v.title || 'vi phạm nội quy'}`, parts.join(' · '), severity, `/vi-pham?tab=list&studentId=${studentId}`));
    }
  }

  if (want('commendation')) {
    for (const k of db.select().from(commendations).where(eq(commendations.studentId, studentId)).all()) {
      const parts = [COMMENDATION_KIND_LABEL[k.kind]];
      if (k.points) parts.push(`+${k.points} điểm`);
      if (k.note) parts.push(excerpt(k.note));
      out.push(item('commendation', k.id, k.date, `Khen thưởng: ${k.title}`, parts.join(' · '), 'info', `/vi-pham?tab=khen-thuong&studentId=${studentId}`));
    }
  }

  if (want('attendance')) {
    for (const a of db.select().from(attendance).where(eq(attendance.studentId, studentId)).all()) {
      const session = a.session === 'sang' ? 'buổi sáng' : 'buổi chiều';
      out.push(
        item(
          'attendance',
          a.id,
          a.date,
          `Nghỉ học ${ATTENDANCE_KIND_LABEL[a.kind].toLowerCase()} (${session})`,
          a.reason ? excerpt(a.reason) : '',
          a.kind === 'khong_phep' ? 'warning' : null,
          '/chuyen-can',
        ),
      );
    }
  }

  if (want('payment')) {
    const rows = db
      .select({ p: fundPayments, itemName: fundItems.name })
      .from(fundPayments)
      .innerJoin(fundItems, eq(fundItems.id, fundPayments.itemId))
      .where(eq(fundPayments.studentId, studentId))
      .all();
    for (const { p, itemName } of rows) {
      const detail = p.exempt ? `Miễn${p.amount ? ` (${formatVND(p.amount)})` : ''}` : formatVND(p.amount);
      out.push(item('payment', p.id, p.paidAt, `Nộp tiền: ${itemName}`, p.note ? `${detail} · ${excerpt(p.note)}` : detail, null, '/quy-lop'));
    }
  }

  if (want('leave')) {
    for (const l of db.select().from(leaveRequests).where(eq(leaveRequests.studentId, studentId)).all()) {
      const range = l.fromDate === l.toDate ? formatDateVN(l.fromDate) : `${formatDateVN(l.fromDate)} – ${formatDateVN(l.toDate)}`;
      const parts = [`${LEAVE_SESSIONS_LABEL[l.sessions]} · ${LEAVE_STATUS_LABEL[l.status]}`];
      if (l.reason) parts.push(excerpt(l.reason));
      const severity: AlertSeverity | null = l.status === 'cho_duyet' ? 'info' : l.status === 'tu_choi' ? 'warning' : null;
      out.push(item('leave', l.id, l.createdAt, `Đơn xin phép nghỉ ${range}`, parts.join(' · '), severity, '/so-chu-nhiem?tab=xin-phep'));
    }
  }

  if (want('checkin')) {
    for (const k of db.select().from(checkins).where(eq(checkins.studentId, studentId)).all()) {
      out.push(item('checkin', k.id, k.at, `Check-in (${CHECKIN_SOURCE_LABEL[k.source]})`, k.note ? excerpt(k.note) : '', null, '/so-do-lop'));
    }
  }

  if (want('conduct')) {
    for (const r of db.select().from(conductAssessments).where(eq(conductAssessments.studentId, studentId)).all()) {
      const sem = SEMESTER_LABEL[r.semester] ?? `học kì ${r.semester}`;
      out.push(
        item(
          'conduct',
          r.id,
          r.updatedAt,
          `Xếp loại rèn luyện ${sem}: ${LEVEL4_LABEL[r.level]}`,
          r.comment ? excerpt(r.comment) : '',
          r.level === 'CD' ? 'danger' : null,
          '/ren-luyen',
        ),
      );
    }
  }

  if (want('seat') || want('activity')) {
    for (const a of db.select().from(activityLog).where(and(eq(activityLog.studentId, studentId))).all()) {
      const isSeat = a.entity === 'seating';
      if (isSeat && !want('seat')) continue;
      if (!isSeat && !want('activity')) continue;
      out.push(
        isSeat
          ? item('seat', a.id, a.at, a.summary || 'Đổi chỗ ngồi', a.actorDetail, null, '/so-do-lop')
          : item('activity', a.id, a.at, a.summary || `${a.action} ${a.entity}`, a.actorDetail, null, '/cai-dat?tab=nhat-ky'),
      );
    }
  }

  const from = f.from;
  const toExclusive = f.to ? addDays(f.to, 1) : undefined;
  return out
    .filter((it) => (!from || it.at >= from) && (!toExclusive || it.at < toExclusive))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}
