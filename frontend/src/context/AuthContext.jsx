import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('lifeos_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      setAiConfigured(Boolean(res.data.data.aiConfigured));
      return res.data.data.user;
    } catch {
      localStorage.removeItem('lifeos_token');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedInUser } = res.data.data;
    localStorage.setItem('lifeos_token', token);
    setUser(loggedInUser);
    await refreshUser();
    return loggedInUser;
  };

  const register = async ({ name, email, password, timezone }) => {
    const res = await api.post('/auth/register', { name, email, password, timezone });
    const { token, user: newUser } = res.data.data;
    localStorage.setItem('lifeos_token', token);
    setUser(newUser);
    await refreshUser();
    return newUser;
  };

  const logout = () => {
    localStorage.removeItem('lifeos_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        aiConfigured,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
