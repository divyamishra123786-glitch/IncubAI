import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, registerApiHandlers } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [selectedCohortId, setSelectedCohortId] = useState('');

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.get('/api/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    registerApiHandlers({
      onUnauthorized: () => setUser(null),
      onNetworkStatus: (isOff) => setOffline(isOff),
    });
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const res = await api.post('/api/auth/login', { email, password });
    setUser(res.user);
    return res.user;
  };

  const signup = async (name, email, password) => {
    const res = await api.post('/api/auth/signup', { name, email, password });
    setUser(res.user);
    return res.user;
  };

  const signupMentor = async (payload) => {
    const res = await api.post('/api/auth/signup-mentor', payload);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api.post('/api/auth/logout');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        offline,
        selectedCohortId,
        setSelectedCohortId,
        refreshMe,
        login,
        signup,
        signupMentor,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
