import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const FULL_NAME_REGEX = /^[A-Za-z]+(?: [A-Za-z]+)*$/;

function validateFullName(rawName) {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return 'Full name is required.';
  }
  if (!FULL_NAME_REGEX.test(trimmed)) {
    return 'Full name must contain English letters and spaces only (no numbers or symbols).';
  }
  return '';
}

function validatePassword(pwd) {
  if (pwd.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(pwd)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(pwd)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(pwd)) {
    return 'Password must include at least one number.';
  }
  return '';
}

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  function handleNameChange(e) {
    const cleaned = e.target.value.replace(/[^A-Za-z ]/g, '');
    setName(cleaned);
  }

  function handleSwitchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);

    try {
      if (mode === 'login') {
        const userData = await login(email, password);
        if (!userData?.role) {
          throw new Error('User profile or role not found in Firestore.');
        }
        navigate(`/${userData.role}`);
      } else {
        const nameError = validateFullName(name);
        if (nameError) {
          throw new Error(nameError);
        }

        const passwordError = validatePassword(password);
        if (passwordError) {
          throw new Error(passwordError);
        }

        const trimmedName = name.trim().replace(/\s+/g, ' ');
        const userData = await register({
          name: trimmedName,
          email,
          password,
          role: 'student',
        });
        navigate(`/${userData.role}`);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Student Attendance & Results</h1>
          <p>
            {mode === 'login'
              ? 'Sign in with your account credentials'
              : 'Create a student account to access your portal'}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => handleSwitchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => handleSwitchMode('register')}
          >
            Student Register
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="form-group">
              <label>Full Name</label>
              <input
                type="text"
                placeholder="English letters only (e.g. Abel Tesfaye)"
                value={name}
                onChange={handleNameChange}
                required
              />
            </div>
          )}

          <div className="form-group">
            <label>Email Address</label>
            <input
              type="email"
              placeholder="name@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              placeholder="8+ chars, uppercase, lowercase & number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }} disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Student Account'}
          </button>
        </form>
      </div>
    </div>
  );
}