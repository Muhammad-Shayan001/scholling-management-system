'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { saveAttendanceRecords } from './actions';

type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave' | 'excused';

interface AttendanceStudent {
  id: string;
  name: string;
  admissionNumber: string;
  status: AttendanceStatus | '';
}

interface AttendanceFormProps {
  classId: string;
  date: string;
  students: AttendanceStudent[];
}

const statuses: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'leave', label: 'Leave' },
  { value: 'excused', label: 'Excused' },
];

export function AttendanceForm({ classId, date, students: initialStudents }: AttendanceFormProps) {
  const [students, setStudents] = useState(initialStudents);
  const [isPending, startTransition] = useTransition();

  function setAll(status: AttendanceStatus) {
    setStudents((current) => current.map((student) => ({ ...student, status })));
  }

  function save() {
    const entries = students
      .filter((student): student is AttendanceStudent & { status: AttendanceStatus } => Boolean(student.status))
      .map(({ id, status }) => ({ studentId: id, status }));

    if (entries.length === 0) {
      toast.error('Mark at least one student before saving.');
      return;
    }

    startTransition(async () => {
      const result = await saveAttendanceRecords({ classId, date, entries });
      if (result.error) {
        toast.error(result.error);
        return;
      }

      toast.success(`Saved attendance for ${entries.length} student${entries.length === 1 ? '' : 's'}.`);
    });
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-900">Class roster</h2>
          <p className="mt-1 text-sm text-slate-500">{students.length} active students</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAll('present')}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Mark all present
          </button>
          <button
            type="button"
            onClick={() => setAll('absent')}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Mark all absent
          </button>
        </div>
      </div>

      {students.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">There are no active student enrollments for this class.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Admission number</th>
                  <th className="px-5 py-3 font-semibold">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((student, index) => (
                  <tr key={student.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{student.name}</td>
                    <td className="px-5 py-3 text-slate-600">{student.admissionNumber}</td>
                    <td className="px-5 py-3">
                      <select
                        aria-label={`Attendance for ${student.name}`}
                        value={student.status}
                        onChange={(event) => {
                          const status = event.target.value as AttendanceStatus | '';
                          setStudents((current) =>
                            current.map((entry, entryIndex) =>
                              entryIndex === index ? { ...entry, status } : entry,
                            ),
                          );
                        }}
                        className="min-w-36 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700"
                      >
                        <option value="">Not marked</option>
                        {statuses.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end border-t border-slate-100 p-5">
            <button
              type="button"
              onClick={save}
              disabled={isPending}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? 'Saving…' : 'Save attendance'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
