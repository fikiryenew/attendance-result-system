import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ title, tabs, activeTab, onTabChange, children }) {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand">
            <h2>Academic Portal</h2>
            <span>Attendance & Results</span>
          </div>

          <nav className="nav-list">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => onTabChange(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <button className="btn btn-outline" onClick={handleLogout}>
          Sign Out
        </button>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <h1 className="topbar-title">{title}</h1>
          <div className="user-pill">
            <span>{profile?.name}</span>
            <span className="badge badge-blue">{profile?.role}</span>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}