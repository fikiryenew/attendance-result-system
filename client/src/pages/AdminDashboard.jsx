import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import DashboardLayout from '../components/DashboardLayout';

const TABS = [
  { id: 'overview', label: 'Overview & Reports' },
  { id: 'students', label: 'Manage Students' },
  { id: 'classes', label: 'Manage Classes' },
  { id: 'subjects', label: 'Manage Subjects' },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState('');

  // Student form state
  const [studentForm, setStudentForm] = useState({ name: '', email: '', classId: '' });
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');

  // Class form state
  const [classForm, setClassForm] = useState({ name: '', teacherId: '' });
  const [editingClassId, setEditingClassId] = useState(null);

  // Subject form state
  const [subjectForm, setSubjectForm] = useState({ name: '', classId: '', teacherId: '' });
  const [editingSubjectId, setEditingSubjectId] = useState(null);

  // Report filters
  const [attClassFilter, setAttClassFilter] = useState('');
  const [attDateFilter, setAttDateFilter] = useState('');
  const [resClassFilter, setResClassFilter] = useState('');
  const [resSubjectFilter, setResSubjectFilter] = useState('');
  const [resExamFilter, setResExamFilter] = useState('');

  async function loadAll() {
    const [stuSnap, teaSnap, clsSnap, subSnap, attSnap, resSnap] = await Promise.all([
      getDocs(collection(db, 'students')),
      getDocs(query(collection(db, 'users'), where('role', '==', 'teacher'))),
      getDocs(collection(db, 'classes')),
      getDocs(collection(db, 'subjects')),
      getDocs(collection(db, 'attendance')),
      getDocs(collection(db, 'results')),
    ]);

    setStudents(stuSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setTeachers(teaSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setClasses(clsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setSubjects(subSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setAttendance(attSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    setResults(resSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }

  useEffect(() => {
    loadAll();
  }, []);

  function notify(text) {
    setMessage(text);
    setTimeout(() => setMessage(''), 3000);
  }

  // --- Student CRUD ---
  async function handleSaveStudent(e) {
    e.preventDefault();
    if (!studentForm.name.trim() || !studentForm.email.trim()) return;

    const payload = {
      name: studentForm.name.trim(),
      email: studentForm.email.trim().toLowerCase(),
      classId: studentForm.classId || '',
    };

    if (editingStudentId) {
      await updateDoc(doc(db, 'students', editingStudentId), payload);
      setEditingStudentId(null);
      notify('Student updated.');
    } else {
      await addDoc(collection(db, 'students'), payload);
      notify('Student added.');
    }
    setStudentForm({ name: '', email: '', classId: '' });
    loadAll();
  }

  async function handleDeleteStudent(id) {
    await deleteDoc(doc(db, 'students', id));
    notify('Student deleted.');
    loadAll();
  }

  // --- Class CRUD ---
  async function handleSaveClass(e) {
    e.preventDefault();
    if (!classForm.name.trim()) return;

    const payload = {
      name: classForm.name.trim(),
      teacherId: classForm.teacherId || '',
    };

    if (editingClassId) {
      await updateDoc(doc(db, 'classes', editingClassId), payload);
      setEditingClassId(null);
      notify('Class updated.');
    } else {
      await addDoc(collection(db, 'classes'), payload);
      notify('Class created.');
    }
    setClassForm({ name: '', teacherId: '' });
    loadAll();
  }

  async function handleDeleteClass(id) {
    await deleteDoc(doc(db, 'classes', id));
    notify('Class deleted.');
    loadAll();
  }

  // --- Subject CRUD ---
  async function handleSaveSubject(e) {
    e.preventDefault();
    if (!subjectForm.name.trim()) return;

    const payload = {
      name: subjectForm.name.trim(),
      classId: subjectForm.classId || '',
      teacherId: subjectForm.teacherId || '',
    };

    if (editingSubjectId) {
      await updateDoc(doc(db, 'subjects', editingSubjectId), payload);
      setEditingSubjectId(null);
      notify('Subject updated.');
    } else {
      await addDoc(collection(db, 'subjects'), payload);
      notify('Subject created.');
    }
    setSubjectForm({ name: '', classId: '', teacherId: '' });
    loadAll();
  }

  async function handleDeleteSubject(id) {
    await deleteDoc(doc(db, 'subjects', id));
    notify('Subject deleted.');
    loadAll();
  }

  // Helpers
  const classNameById = (id) => classes.find((c) => c.id === id)?.name || 'Unassigned';
  const teacherNameById = (id) => teachers.find((t) => t.id === id)?.name || 'Unassigned';
  const studentNameById = (id) => students.find((s) => s.id === id)?.name || 'Unknown';
  const subjectNameById = (id) => subjects.find((s) => s.id === id)?.name || 'Unknown';

  const filteredStudents = students.filter((s) =>
    s.name.toLowerCase().includes(studentSearch.toLowerCase())
  );

  const filteredAttendance = attendance.filter((a) => {
    if (attClassFilter && a.classId !== attClassFilter) return false;
    if (attDateFilter && a.date !== attDateFilter) return false;
    return true;
  });

  // Ranked Class Results sorted by total marks
  const rankedResults = useMemo(() => {
    const filtered = results.filter((r) => {
      if (resClassFilter && r.classId !== resClassFilter) return false;
      if (resSubjectFilter && r.subjectId !== resSubjectFilter) return false;
      if (resExamFilter && r.exam !== resExamFilter) return false;
      return true;
    });

    const totalsByStudent = {};
    filtered.forEach((r) => {
      if (!totalsByStudent[r.studentId]) {
        totalsByStudent[r.studentId] = { studentId: r.studentId, total: 0, count: 0 };
      }
      totalsByStudent[r.studentId].total += Number(r.marks || 0);
      totalsByStudent[r.studentId].count += 1;
    });

    return Object.values(totalsByStudent)
      .sort((a, b) => b.total - a.total)
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
        average: item.count ? (item.total / item.count).toFixed(1) : '0.0',
      }));
  }, [results, resClassFilter, resSubjectFilter, resExamFilter]);

  return (
    <DashboardLayout
      title="Admin Control Center"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {message && <div className="alert alert-success">{message}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Students</div>
          <div className="stat-value">{students.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Registered Teachers</div>
          <div className="stat-value">{teachers.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Classes</div>
          <div className="stat-value">{classes.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Subjects</div>
          <div className="stat-value">{subjects.length}</div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Ranked Class Results Report</h2>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <select value={resClassFilter} onChange={(e) => setResClassFilter(e.target.value)}>
                  <option value="">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select value={resSubjectFilter} onChange={(e) => setResSubjectFilter(e.target.value)}>
                  <option value="">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select value={resExamFilter} onChange={(e) => setResExamFilter(e.target.value)}>
                  <option value="">All Exams</option>
                  <option value="Midterm">Midterm</option>
                  <option value="Final">Final</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Student</th>
                    <th>Subjects Graded</th>
                    <th>Total Marks</th>
                    <th>Average</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedResults.length === 0 ? (
                    <tr><td colSpan="5">No results recorded yet.</td></tr>
                  ) : (
                    rankedResults.map((row) => (
                      <tr key={row.studentId}>
                        <td><span className="badge badge-blue">#{row.rank}</span></td>
                        <td>{studentNameById(row.studentId)}</td>
                        <td>{row.count}</td>
                        <td><strong>{row.total}</strong></td>
                        <td>{row.average}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Attendance Records</h2>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <select value={attClassFilter} onChange={(e) => setAttClassFilter(e.target.value)}>
                  <option value="">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={attDateFilter}
                  onChange={(e) => setAttDateFilter(e.target.value)}
                />
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Class</th>
                    <th>Student</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAttendance.length === 0 ? (
                    <tr><td colSpan="4">No attendance records match.</td></tr>
                  ) : (
                    filteredAttendance.map((a) => (
                      <tr key={a.id}>
                        <td>{a.date}</td>
                        <td>{classNameById(a.classId)}</td>
                        <td>{studentNameById(a.studentId)}</td>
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
        </>
      )}

      {activeTab === 'students' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{editingStudentId ? 'Edit Student' : 'Add Student'}</h2>
          </div>

          <form className="form-grid" onSubmit={handleSaveStudent} style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label>Full Name</label>
              <input
                value={studentForm.name}
                onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                placeholder="Student name"
                required
              />
            </div>
            <div className="form-group">
              <label>Email (matches Student Login)</label>
              <input
                type="email"
                value={studentForm.email}
                onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                placeholder="student@school.edu"
                required
              />
            </div>
            <div className="form-group">
              <label>Assigned Class (One Class Only)</label>
              <select
                value={studentForm.classId}
                onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
              >
                <option value="">-- Select Class --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              {editingStudentId ? 'Update Student' : 'Add Student'}
            </button>
          </form>

          <div className="card-header">
            <h3 className="card-title">Student Directory</h3>
            <input
              style={{ maxWidth: '260px' }}
              placeholder="Search students by name..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Class</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.email}</td>
                    <td>{classNameById(s.classId)}</td>
                    <td style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingStudentId(s.id);
                          setStudentForm({ name: s.name, email: s.email, classId: s.classId || '' });
                        }}
                      >
                        Edit
                      </button>
                      <button className="btn btn-danger" onClick={() => handleDeleteStudent(s.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'classes' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{editingClassId ? 'Edit Class' : 'Create Class'}</h2>
          </div>

          <form className="form-grid" onSubmit={handleSaveClass} style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label>Class Name</label>
              <input
                value={classForm.name}
                onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                placeholder="e.g., Grade 10 - Section A"
                required
              />
            </div>
            <div className="form-group">
              <label>Assign Class Teacher</label>
              <select
                value={classForm.teacherId}
                onChange={(e) => setClassForm({ ...classForm, teacherId: e.target.value })}
              >
                <option value="">-- Select Teacher --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              {editingClassId ? 'Update Class' : 'Add Class'}
            </button>
          </form>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Class Name</th>
                  <th>Assigned Teacher</th>
                  <th>Students Count</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{teacherNameById(c.teacherId)}</td>
                    <td>{students.filter((s) => s.classId === c.id).length}</td>
                    <td style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingClassId(c.id);
                          setClassForm({ name: c.name, teacherId: c.teacherId || '' });
                        }}
                      >
                        Edit
                      </button>
                      <button className="btn btn-danger" onClick={() => handleDeleteClass(c.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'subjects' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{editingSubjectId ? 'Edit Subject' : 'Add Subject'}</h2>
          </div>

          <form className="form-grid" onSubmit={handleSaveSubject} style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label>Subject Name</label>
              <input
                value={subjectForm.name}
                onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                placeholder="e.g., Mathematics"
                required
              />
            </div>
            <div className="form-group">
              <label>Class</label>
              <select
                value={subjectForm.classId}
                onChange={(e) => setSubjectForm({ ...subjectForm, classId: e.target.value })}
              >
                <option value="">-- Select Class --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Assigned Teacher</label>
              <select
                value={subjectForm.teacherId}
                onChange={(e) => setSubjectForm({ ...subjectForm, teacherId: e.target.value })}
              >
                <option value="">-- Select Teacher --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              {editingSubjectId ? 'Update Subject' : 'Add Subject'}
            </button>
          </form>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Teacher</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td>{sub.name}</td>
                    <td>{classNameById(sub.classId)}</td>
                    <td>{teacherNameById(sub.teacherId)}</td>
                    <td style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingSubjectId(sub.id);
                          setSubjectForm({
                            name: sub.name,
                            classId: sub.classId || '',
                            teacherId: sub.teacherId || '',
                          });
                        }}
                      >
                        Edit
                      </button>
                      <button className="btn btn-danger" onClick={() => handleDeleteSubject(sub.id)}>
                        Delete
                      </button>
                    </td>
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