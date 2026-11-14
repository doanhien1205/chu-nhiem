import { useMemo, useState, type ReactNode } from 'react';
import { Crown, Plus, RotateCcw, Save, Shuffle, Users } from 'lucide-react';
import type { ClassOrganization, Student, StudentRole } from '../../../shared/types';
import { STUDENT_ROLE_LABEL } from '../../../shared/labels';
import { useAutoGroups, useOrganization, useSaveOrganization } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { compareVietnameseNames } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { useUnsavedWarning } from '../scores/useUnsavedWarning';
import { StudentPicker } from '../violations/StudentPicker';

/** Chức vụ ban cán sự chỉ có một người */
const SINGLE_ROLES: readonly StudentRole[] = ['lop_truong', 'lop_pho_hoc_tap', 'lop_pho_lao_dong', 'lop_pho_van_the', 'thu_quy'];

interface Member {
  id: number;
  name: string;
  role: StudentRole;
  groupNo: number | null;
}

function membersFromOrg(org: ClassOrganization): Map<number, Member> {
  const m = new Map<number, Member>();
  for (const g of org.groups) for (const s of g.students) m.set(s.studentId, { id: s.studentId, name: s.studentName, role: s.role, groupNo: g.groupNo });
  for (const s of org.unassigned) m.set(s.studentId, { id: s.studentId, name: s.studentName, role: '', groupNo: null });
  for (const r of org.roles) {
    const cur = m.get(r.studentId);
    if (cur) cur.role = r.role;
    else m.set(r.studentId, { id: r.studentId, name: r.studentName, role: r.role, groupNo: null });
  }
  return m;
}

/** Tab "Tổ chức lớp": ban cán sự và các tổ. */
export function OrganizationTab() {
  const { classId } = useCurrentClass();
  const q = useOrganization(classId);
  if (q.isPending) {
    return (
      <Card>
        <SkeletonText lines={10} />
      </Card>
    );
  }
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return <OrganizationEditor key={q.dataUpdatedAt} classId={classId} org={q.data} />;
}

function OrganizationEditor({ classId, org }: { classId: number; org: ClassOrganization }) {
  const toast = useToast();
  const save = useSaveOrganization(classId);
  const auto = useAutoGroups(classId);
  const base = useMemo(() => membersFromOrg(org), [org]);
  const [draft, setDraft] = useState<Map<number, Member>>(() => new Map([...base].map(([k, v]) => [k, { ...v }])));
  const [extraGroups, setExtraGroups] = useState(0);
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoCount, setAutoCount] = useState<number | null>(Math.max(4, ...org.groups.map((g) => g.groupNo)));

  const members = useMemo(() => [...draft.values()].sort((a, b) => compareVietnameseNames(a.name, b.name)), [draft]);
  const maxGroup = Math.max(0, ...members.map((m) => m.groupNo ?? 0));
  const groupCount = maxGroup + extraGroups;
  const changed = members.filter((m) => {
    const b = base.get(m.id);
    return !b || b.role !== m.role || b.groupNo !== m.groupNo;
  });
  const dirty = changed.length > 0;
  useUnsavedWarning(dirty);

  // StudentPicker cần kiểu Student – tạo đối tượng tối thiểu
  const pickerStudents = useMemo<Student[]>(
    () =>
      members.map((m, i) => ({
        id: m.id,
        classId,
        code: '',
        fullName: m.name,
        dob: null,
        gender: 'khac',
        ethnicity: '',
        address: '',
        status: 'active',
        joinedAt: null,
        leftAt: null,
        exemptSubjectCodes: [],
        role: m.role,
        groupNo: m.groupNo,
        note: '',
        sortOrder: i,
        createdAt: '',
        updatedAt: '',
      })),
    [members, classId],
  );

  const update = (fn: (m: Map<number, Member>) => void) =>
    setDraft((prev) => {
      const next = new Map([...prev].map(([k, v]) => [k, { ...v }]));
      fn(next);
      return next;
    });

  const holderOf = (role: StudentRole) => members.find((m) => m.role === role)?.id ?? null;

  const setSingleRole = (role: StudentRole, id: number | '') =>
    update((m) => {
      for (const x of m.values()) if (x.role === role) x.role = '';
      if (id !== '') {
        const s = m.get(id);
        if (s) s.role = role;
      }
    });

  const setSaoDo = (ids: number[]) =>
    update((m) => {
      const want = new Set(ids);
      for (const x of m.values()) {
        if (x.role === 'sao_do' && !want.has(x.id)) x.role = '';
        if (want.has(x.id)) x.role = 'sao_do';
      }
    });

  const setGroupRole = (groupNo: number, role: 'to_truong' | 'to_pho', id: number | '') =>
    update((m) => {
      for (const x of m.values()) if (x.groupNo === groupNo && x.role === role) x.role = '';
      if (id !== '') {
        const s = m.get(id);
        if (s) s.role = role;
      }
    });

  const moveTo = (id: number, groupNo: number | null) =>
    update((m) => {
      const s = m.get(id);
      if (!s || s.groupNo === groupNo) return;
      s.groupNo = groupNo;
      if (s.role === 'to_truong' || s.role === 'to_pho') s.role = '';
    });

  const doSave = async () => {
    try {
      await save.mutateAsync({ assignments: changed.map((m) => ({ studentId: m.id, groupNo: m.groupNo, role: m.role })) });
      toast.success(`Đã lưu tổ chức lớp (${changed.length} học sinh)`);
    } catch (e) {
      toast.error('Không lưu được', { description: errorMessage(e) });
    }
  };

  const doAuto = async () => {
    if (!autoCount) return;
    try {
      await auto.mutateAsync(autoCount);
      setAutoOpen(false);
      toast.success(`Đã chia lớp thành ${autoCount} tổ`);
    } catch (e) {
      toast.error('Không chia tổ được', { description: errorMessage(e) });
    }
  };

  const allOptions: SelectOption<number>[] = members.map((m) => ({
    value: m.id,
    label: m.role && !SINGLE_ROLES.includes(m.role) ? m.name : m.role ? `${m.name} (${STUDENT_ROLE_LABEL[m.role]})` : m.name,
  }));
  const groupOptions: SelectOption<number>[] = Array.from({ length: groupCount }, (_, i) => ({ value: i + 1, label: `Tổ ${i + 1}` }));
  const unassigned = members.filter((m) => m.groupNo === null);
  const roleBadge = (r: StudentRole) =>
    r ? (
      <Badge size="sm" tone={r === 'to_truong' || r === 'lop_truong' ? 'brand' : 'neutral'}>
        {STUDENT_ROLE_LABEL[r]}
      </Badge>
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Callout tone="info" compact className="min-w-0 flex-1">
          Tổ được dùng để tự xếp chỗ “theo tổ” ở trang Sơ đồ lớp. Mỗi học sinh giữ một chức vụ; chọn chức vụ mới sẽ thay chức vụ cũ.
        </Callout>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" leftIcon={<Shuffle />} onClick={() => setAutoOpen(true)}>
            Chia tổ tự động
          </Button>
          {dirty && (
            <Button variant="ghost" leftIcon={<RotateCcw />} onClick={() => setDraft(new Map([...base].map(([k, v]) => [k, { ...v }])))}>
              Bỏ thay đổi
            </Button>
          )}
          <Button leftIcon={<Save />} onClick={() => void doSave()} loading={save.isPending} disabled={!dirty}>
            Lưu{dirty ? ` (${changed.length})` : ''}
          </Button>
        </div>
      </div>

      {members.length === 0 ? (
        <Callout tone="warning">Lớp chưa có học sinh đang học.</Callout>
      ) : (
        <>
          <Card>
            <CardHeader icon={<Crown />} title="Ban cán sự lớp" />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SINGLE_ROLES.map((r) => (
                <Select
                  key={r}
                  label={STUDENT_ROLE_LABEL[r]}
                  options={allOptions}
                  value={holderOf(r)}
                  placeholder="— Chưa chọn —"
                  onValueChange={(v) => setSingleRole(r, v)}
                />
              ))}
            </div>
            <div className="mt-3">
              <StudentPicker
                label="Sao đỏ"
                students={pickerStudents}
                value={members.filter((m) => m.role === 'sao_do').map((m) => m.id)}
                onChange={setSaoDo}
                hint="Có thể chọn nhiều học sinh."
              />
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: groupCount }, (_, i) => i + 1).map((g) => {
              const list = members.filter((m) => m.groupNo === g);
              const opts: SelectOption<number>[] = list.map((m) => ({ value: m.id, label: m.name }));
              return (
                <Card key={g} flush>
                  <CardHeader divider icon={<Users />} title={`Tổ ${g}`} description={`${list.length} học sinh`} className="px-4 py-3" />
                  <div className="grid grid-cols-2 gap-2 px-4 pt-3">
                    <Select
                      size="sm"
                      label="Tổ trưởng"
                      options={opts}
                      value={list.find((m) => m.role === 'to_truong')?.id ?? null}
                      placeholder="—"
                      onValueChange={(v) => setGroupRole(g, 'to_truong', v)}
                    />
                    <Select
                      size="sm"
                      label="Tổ phó"
                      options={opts}
                      value={list.find((m) => m.role === 'to_pho')?.id ?? null}
                      placeholder="—"
                      onValueChange={(v) => setGroupRole(g, 'to_pho', v)}
                    />
                  </div>
                  <MemberList members={list} groupOptions={groupOptions} onMove={moveTo} roleBadge={roleBadge} />
                </Card>
              );
            })}
            <button
              type="button"
              onClick={() => setExtraGroups((n) => n + 1)}
              className="flex min-h-32 items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong text-sm text-fg-muted hover:border-brand-400 hover:text-brand-600"
            >
              <Plus className="size-4" aria-hidden="true" /> Thêm tổ
            </button>
          </div>

          <Card flush>
            <CardHeader divider title="Chưa xếp tổ" description={unassigned.length > 0 ? `${unassigned.length} học sinh` : 'Mọi học sinh đã có tổ.'} className="px-4 py-3" />
            {unassigned.length > 0 && <MemberList members={unassigned} groupOptions={groupOptions} onMove={moveTo} roleBadge={roleBadge} columns />}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={autoOpen}
        title="Chia tổ tự động?"
        description="Chia đều học sinh đang học vào các tổ theo thứ tự tên, xen kẽ nam/nữ. Cách chia tổ hiện tại (kể cả thay đổi chưa lưu) sẽ bị thay thế; chức vụ được giữ nguyên."
        confirmLabel="Chia tổ"
        loading={auto.isPending}
        onConfirm={doAuto}
        onCancel={() => setAutoOpen(false)}
      >
        <NumberInput label="Số tổ" value={autoCount} onValueChange={setAutoCount} min={1} max={10} decimals={0} />
      </ConfirmDialog>
    </div>
  );
}

function MemberList({
  members,
  groupOptions,
  onMove,
  roleBadge,
  columns,
}: {
  members: Member[];
  groupOptions: SelectOption<number>[];
  onMove: (id: number, g: number | null) => void;
  roleBadge: (r: StudentRole) => ReactNode;
  columns?: boolean;
}) {
  if (members.length === 0) return <p className="px-4 py-3 text-sm text-fg-muted">Chưa có thành viên.</p>;
  return (
    <ul className={columns ? 'grid grid-cols-1 gap-x-4 px-4 py-2 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-border px-4 py-1'}>
      {members.map((m) => (
        <li key={m.id} className="flex items-center gap-2 py-1.5">
          <span className="min-w-0 flex-1 truncate text-sm">{m.name}</span>
          {roleBadge(m.role)}
          <Select
            size="sm"
            aria-label={`Tổ của ${m.name}`}
            options={groupOptions}
            value={m.groupNo}
            placeholder="Chưa xếp"
            onValueChange={(v) => onMove(m.id, v === '' ? null : v)}
            containerClassName="w-28 shrink-0"
          />
        </li>
      ))}
    </ul>
  );
}
