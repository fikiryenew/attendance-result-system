import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';

const TABS = [
  { id: 'attendance', label: 'Mark Attendance' },
  { id: 'marks', label: 'Enter Marks' },
  { id: 'reports', label: 'Class Reports' },
];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('attendance');

  const [myClasses, setMyClasses] = useState([]);
  const [mySubjects, setMySubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [attendanceDocs, setAttendanceDocs] = useState([]);
  const [resultDocs, setResultDocs] = useState([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attendanceDraft, setAttendanceDraft] = useState({});

  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedExam, setSelectedExam] = useState('Midterm');
  const [marksDraft, setMarksDraft] = useState({});

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadTeacherData() {
    if (!user) return;

    const [clsSnap, subSnap, stuSnap, attSnap, resSnap] = await Promise.all([
      getDocs(query(collection(db, 'classes'), where('teacherId', '==', user.uid))),
      getDocs(query(collection(db, 'subjects'), where('teacherId', '==', user.uid))),
      getDocs(collection(db, 'students')),
      getDocs(collection(db, 'attendance')),
      getDocs(collection(db, 'results')),
    ]);

    const teacherSubjects = subSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const directClasses = clsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Include classes where teacher is either class teacher or teaches a subject
    const allClsSnap = await getDocs(collection(db, 'classes'));
    const allClasses = allClsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const subjectClassIds = new Set(teacherSubjects.map((s) => s.classId));
    const mergedClasses = allClasses.filter(
      (c) => c.teacherId === user.uid || subjectClassIds.has(c.id)
    );

    const finalClasses = mergedClasses.length > 0 ? mergedClasses : directClasses;
    setMyClasses(finalClasses);
    setMySubjects(teacherSubjects);
    setStudents(stuSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setAttendanceDocs(attSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setResultDocs(resSnap.docs.map((d) => ({ id: d.id, ...d.data() })));

    if (!selectedClassId && finalClasses.length > 0) {
      setSelectedClassId(finalClasses[0].id);
    }
  }

  useEffect(() => {
    loadTeacherData();
  }, [user]);

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === selectedClassId),
    [students, selectedClassId]
  );

  const classSubjects = useMemo(
    () => mySubjects.filter((s) => !selectedClassId || s.classId === selectedClassId),
    [mySubjects, selectedClassId]
  );

  useEffect(() => {
    if (classSubjects.length > 0 && !classSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(classSubjects[0].id);
    }
  }, [classSubjects, selectedSubjectId]);

  // Pre-fill existing attendance for selected class & date so teacher can edit seamlessly
  useEffect(() => {
    const draft = {};
    classStudents.forEach((stu) => {
      const existing = attendanceDocs.find(
        (a) => a.classId === selectedClassId && a.studentId === stu.id && a.date === selectedDate
      );
      draft[stu.id] = existing ? existing.status : 'present';
    });
    setAttendanceDraft(draft);
  }, [classStudents, attendanceDocs, selectedClassId, selectedDate]);

  // Pre-fill existing marks for selected subject & exam
  useEffect(() => {
    const draft = {};
    classStudents.forEach((stu) => {
      const existing = resultDocs.find(
        (r) =>
          r.studentId === stu.id &&
          r.subjectId === selectedSubjectId &&
          r.exam === selectedExam
      );
      draft[stu.id] = existing !== undefined ? String(existing.marks) : '';
    });
    setMarksDraft(draft);
  }, [classStudents, resultDocs, selectedSubjectId, selectedExam]);

  function notify(msg) {
    setMessage(msg);
    setError('');
    setTimeout(() => setMessage(''), 3000);
  }

  async function handleSaveAttendance(e) {
    e.preventDefault();
    if (!selectedClassId || !selectedDate) return;

    await Promise.all(
      classStudents.map((stu) => {
        const docId = `${selectedClassId}_${stu.id}_${selectedDate}`;
        return setDoc(doc(db, 'attendance', docId), {
          classId: selectedClassId,
          studentId: stu.id,
          date: selectedDate,
          status: attendanceDraft[stu.id] || 'present',
          markedBy: user.uid,
        });
      })
    );

    notify(`Attendance saved for ${selectedDate}.`);
    loadTeacherData();
  }

  async function handleSaveMarks(e) {
    e.preventDefault();
    if (!selectedClassId || !selectedSubjectId) return;

    for (const stu of classStudents) {
      const raw = marksDraft[stu.id];
      if (raw === '' || raw === undefined) continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > 100) {
        setError(`Invalid marks for ${stu.name}. Marks must be between 0 and 100.`);
        return;
      }
    }

    await Promise.all(
      classStudents
        .filter((stu) => marksDraft[stu.id] !== '' && marksDraft[stu.id] !== undefined)
        .map((stu) => {
          const docId = `${stu.id}_${selectedSubjectId}_${selectedExam}`;
          return setDoc(doc(db, 'results', docId), {
            studentId: stu.id,
            classId: selectedClassId,
            subjectId: selectedSubjectId,
            exam: selectedExam,
            marks: Number(marksDraft[stu.id]),
            enteredBy: user.uid,
          });
        })
    );

    notify(`${selectedExam} marks saved.`);
    loadTeacherData();
  }

  const rankedClassReport = useMemo(() => {
    const classRes = resultDocs.filter((r) => r.classId === selectedClassId);
    return classStudents
      .map((stu) => {
        const stuMarks = classRes.filter((r) => r.studentId === stu.id);
        const total = stuMarks.reduce((acc, r) => acc + Number(r.marks || 0), 0);
        const avg = stuMarks.length ? (total / stuMarks.length).toFixed(1) : '0.0';
        return { student: stu, total, avg, count: stuMarks.length };
      })
      .sort((a, b) => b.total - a.total)
      .map((row, index) => ({ ...row, rank: index + 1 }));
  }, [classStudents, resultDocs, selectedClassId]);

  return (
    <DashboardLayout
      title="Teacher Workspace"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Classes</div>
          <div className="stat-value">{myClasses.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">My Subjects</div>
          <div className="stat-value">{mySubjects.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Students in Selected Class</div>
          <div className="stat-value">{classStudents.length}</div>
        </div>
      </div>

      {activeTab === 'attendance' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Daily Class Attendance</h2>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
          </div>

          {myClasses.length === 0 ? (
            <p>No classes assigned to you yet. Ask an Admin to assign your class.</p>
          ) : (
            <form onSubmit={handleSaveAttendance}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student Name</th>
                      <th>Email</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classStudents.length === 0 ? (
                      <tr><td colSpan="3">No students enrolled in this class yet.</td></tr>
                    ) : (
                      classStudents.map((stu) => (
                        <tr key={stu.id}>
                          <td>{stu.name}</td>
                          <td>{stu.email}</td>
                          <td>
                            <select
                              value={attendanceDraft[stu.id] || 'present'}
                              onChange={(e) =>
                                setAttendanceDraft({ ...attendanceDraft, [stu.id]: e.target.value })
                              }
                            >
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="late">Late</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {classStudents.length > 0 && (
                <button className="btn btn-primary" style={{ marginTop: '16px' }} type="submit">
                  Save Attendance
                </button>
              )}
            </form>
          )}
        </div>
      )}

      {activeTab === 'marks' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Enter / Edit Student Marks (0–100)</h2>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(e.target.value)}>
                {classSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>{sub.name}</option>
                ))}
              </select>
              <select value={selectedExam} onChange={(e) => setSelectedExam(e.target.value)}>
                <option value="Midterm">Midterm</option>
                <option value="Final">Final</option>
              </select>
            </div>
          </div>

          <form onSubmit={handleSaveMarks}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Marks (0 - 100)</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.length === 0 ? (
                    <tr><td colSpan="2">No students found in this class.</td></tr>
                  ) : (
                    classStudents.map((stu) => (
                      <tr key={stu.id}>
                        <td>{stu.name}</td>
                        <td style={{ maxWidth: '180px' }}>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            placeholder="0 - 100"
                            value={marksDraft[stu.id] ?? ''}
                            onChange={(e) =>
                              setMarksDraft({ ...marksDraft, [stu.id]: e.target.value })
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {classStudents.length > 0 && classSubjects.length > 0 && (
              <button className="btn btn-primary" style={{ marginTop: '16px' }} type="submit">
                Save Marks
              </button>
            )}
          </form>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Class Performance Ranking</h2>
            <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Exams Recorded</th>
                  <th>Total Marks</th>
                  <th>Average</th>
                </tr>
              </thead>
              <tbody>
                {rankedClassReport.map((row) => (
                  <tr key={row.student.id}>
                    <td><span className="badge badge-blue">#{row.rank}</span></td>
                    <td>{row.student.name}</td>
                    <td>{row.count}</td>
                    <td><strong>{row.total}</strong></td>
                    <td>{row.avg}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}