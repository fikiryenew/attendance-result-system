import { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

function buildFallbackProfile(firebaseUser, overrides = {}) {
  return {
    uid: firebaseUser.uid,
    name: overrides.name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
    email: firebaseUser.email || '',
    role: overrides.role || null,
    studentDocId: overrides.studentDocId || '',
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function register({ name, email, password, role, studentDocId = '' }) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const userData = {
      uid: cred.user.uid,
      name,
      email,
      role, // 'admin' | 'teacher' | 'student'
      studentDocId,
    };

    try {
      await setDoc(doc(db, 'users', cred.user.uid), userData);
    } catch (error) {
      console.error('Error saving user profile to Firestore:', error);
    }

    setUser(cred.user);
    setProfile(userData);
    return userData;
  }

  async function login(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    let userData = buildFallbackProfile(cred.user);

    try {
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      if (snap.exists()) {
        userData = snap.data();
      }
    } catch (error) {
      console.error('Error fetching user profile on login:', error);
    }

    setUser(cred.user);
    setProfile(userData);
    return userData;
  }

  async function logout() {
    try {
      await signOut(auth);
    } finally {
      setUser(null);
      setProfile(null);
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'users', currentUser.uid));
        setProfile(snap.exists() ? snap.data() : buildFallbackProfile(currentUser));
      } catch (error) {
        console.error('Error loading user profile in AuthContext:', error);
        setProfile(buildFallbackProfile(currentUser));
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const value = { user, profile, loading, register, login, logout };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}