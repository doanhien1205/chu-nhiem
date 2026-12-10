import { describe, expect, it } from 'vitest';
import { type ThiDuaEntry, weeklyPoints } from './thidua';

const students = [
  { id: 1, name: 'Nguyễn Văn An' },
  { id: 2, name: 'Trần Thị Bình' },
  { id: 3, name: 'Lê Văn Cường' },
  { id: 4, name: 'Phạm Thị Dung' },
];

describe('weeklyPoints – điểm thi đua tuần', () => {
  const entries: ThiDuaEntry[] = [
    { studentId: 1, date: '2026-10-19', points: 2, kind: 'violation' },
    { studentId: 1, date: '2026-10-21', points: 3, kind: 'violation' },
    { studentId: 2, date: '2026-10-20', points: 5, kind: 'violation' },
    { studentId: 3, date: '2026-10-22', points: 2, kind: 'commendation' },
    { studentId: 4, date: '2026-10-18', points: 50, kind: 'violation' }, // ngoài khoảng (tuần trước)
    { studentId: 4, date: '2026-10-26', points: 50, kind: 'violation' }, // ngoài khoảng (tuần sau)
    { studentId: 99, date: '2026-10-20', points: 5, kind: 'violation' }, // học sinh không có trong lớp
  ];

  it('tính điểm, lọc theo khoảng ngày, học sinh không vi phạm giữ điểm gốc', () => {
    const rows = weeklyPoints(entries, students, '2026-10-19', '2026-10-25', 100);
    const byId = new Map(rows.map((r) => [r.studentId, r]));
    expect(byId.get(1)).toMatchObject({ violations: 2, points: 5, commendationPoints: 0, thiDuaPoints: 95 });
    expect(byId.get(2)).toMatchObject({ violations: 1, points: 5, commendationPoints: 0, thiDuaPoints: 95 });
    expect(byId.get(3)).toMatchObject({ violations: 0, points: 0, commendationPoints: 2, thiDuaPoints: 102 });
    expect(byId.get(4)).toMatchObject({ violations: 0, points: 0, thiDuaPoints: 100 });
    expect(rows).toHaveLength(4);
  });

  it('xếp hạng: đồng điểm đồng hạng, hạng kế tiếp nhảy; sắp theo hạng rồi tên', () => {
    const rows = weeklyPoints(entries, students, '2026-10-19', '2026-10-25', 100);
    expect(rows.map((r) => [r.studentName, r.thiDuaPoints, r.rank])).toEqual([
      ['Lê Văn Cường', 102, 1],
      ['Phạm Thị Dung', 100, 2],
      ['Nguyễn Văn An', 95, 3],
      ['Trần Thị Bình', 95, 3],
    ]);
  });

  it('sắp xếp theo tên (từ cuối) kiểu Việt Nam khi đồng hạng', () => {
    const rows = weeklyPoints([], [{ id: 1, name: 'Trần Văn Bảo' }, { id: 2, name: 'Nguyễn Thị Ánh' }, { id: 3, name: 'Lê An' }], '2026-01-01', '2026-01-07', 100);
    expect(rows.map((r) => r.studentName)).toEqual(['Lê An', 'Nguyễn Thị Ánh', 'Trần Văn Bảo']);
    expect(rows.every((r) => r.rank === 1)).toBe(true);
  });

  it('điểm gốc tuỳ chỉnh và điểm âm vẫn xếp hạng đúng', () => {
    const rows = weeklyPoints([{ studentId: 1, date: '2026-10-20', points: 60, kind: 'violation' }], students.slice(0, 2), '2026-10-19', '2026-10-25', 50);
    expect(rows[0]).toMatchObject({ studentId: 2, thiDuaPoints: 50, rank: 1 });
    expect(rows[1]).toMatchObject({ studentId: 1, thiDuaPoints: -10, rank: 2 });
  });

  it('danh sách học sinh rỗng → mảng rỗng', () => {
    expect(weeklyPoints(entries, [], '2026-10-19', '2026-10-25', 100)).toEqual([]);
  });
});
