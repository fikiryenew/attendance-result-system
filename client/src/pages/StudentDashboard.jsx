import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';

const TABS = [
  { id: 'results', label: 'My Report Card' },
  { id: 'attendance', label: 'My Attendance' },
];

function getGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export default function StudentDashboard() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState('results');
  const [studentRecord, setStudentRecord] = useState(null);
  const [className, setClassName] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [results, setResults] = useState([]);

  useEffect(() => {
    async function loadStudentPortal() {
      if (!profile?.email) return;

      const stuSnap = await getDocs(
        query(collection(db, 'students'), where('email', '==', profile.email.toLowerCase()))
      );

      if (stuSnap.empty) return;
      const stu = { id: stuSnap.docs[0].id, ...stuSnap.docs[0].data() };
      setStudentRecord(stu);

      const [clsSnap, subSnap, attSnap, resSnap] = await Promise.all([
        getDocs(collection(db, 'classes')),
        getDocs(collection(db, 'subjects')),
        getDocs(query(collection(db, 'attendance'), where('studentId', '==', stu.id))),
        getDocs(query(collection(db, 'results'), where('studentId', '==', stu.id))),
      ]);

      const cls = clsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).find((c) => c.id === stu.classId);
      setClassName(cls ? cls.name : 'Unassigned');
      setSubjects(subSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setAttendance(attSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setResults(resSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }

    loadStudentPortal();
  }, [profile]);

  const subjectNameById = (id) => subjects.find((s) => s.id === id)?.name || 'Subject';

  // Attendance percentage = days present ÷ total days × 100
  const attendanceStats = useMemo(() => {
    const totalDays = attendance.length;
    const presentDays = attendance.filter((a) => a.status === 'present').length;
    const percentage = totalDays > 0 ? ((presentDays / totalDays) * 100).toFixed(1) : '0.0';
    return { totalDays, presentDays, percentage };
  }, [attendance]);

  const resultSummary = useMemo(() => {
    const total = results.reduce((sum, r) => sum + Number(r.marks || 0), 0);
    const average = results.length > 0 ? total / results.length : 0;
    return {
      total,
      average: average.toFixed(1),
      overallGrade: results.length > 0 ? getGrade(average) : '-',
    };
  }, [results]);

  return (
    <DashboardLayout
      title="Student Portal"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {!studentRecord ? (
        <div className="card">
          <h2 className="card-title">Student Profile Not Linked Yet</h2>
          <p style={{ marginTop: '8px', color: 'var(--text-muted)' }}>
            Ask your Admin to add a student record using your exact login email (
            <strong>{profile?.email}</strong>) and assign you to a class.
          </p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Assigned Class</div>
              <div className="stat-value" style={{ fontSize: '1.3rem' }}>{className}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Attendance Rate</div>
              <div className="stat-value">{attendanceStats.percentage}%</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total / Average</div>
              <div className="stat-value">
                {resultSummary.total} <span style={{ fontSize: '1rem' }}>({resultSummary.average}%)</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Overall Grade</div>
              <div className="stat-value">{resultSummary.overallGrade}</div>
            </div>
          </div>

          {activeTab === 'results' && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Academic Report Card</h2>
                <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  Print / Save PDF Report Card
                </button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Exam</th>
                      <th>Marks</th>
                      <th>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.length === 0 ? (
                      <tr><td colSpan="4">No marks published yet.</td></tr>
                    ) : (
                      results.map((r) => (
                        <tr key={r.id}>
                          <td>{subjectNameById(r.subjectId)}</td>
                          <td>{r.exam}</td>
                          <td><strong>{r.marks}</strong> / 100</td>
                          <td>
                            <span className="badge badge-blue">{getGrade(Number(r.marks))}</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  Attendance History ({attendanceStats.presentDays} Present / {attendanceStats.totalDays} Days)
                </h2>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendance.length === 0 ? (
                      <tr><td colSpan="2">No attendance records yet.</td></tr>
                    ) : (
                      attendance.map((a) => (
                        <tr key={a.id}>
                          <td>{a.date}</td>
                          <td>
                            <span
                              className={`badge ${
                                a.status === 'present'
                                  ? 'badge-green'
                                  : a.status === 'late'
                                  ? 'badge-yellow'
                                  : 'badge-red'
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}