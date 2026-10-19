import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { User } from '../types';
import { authService, hasLiveSession, LoginResult } from '../services/api';
import { ensurePushSubscription, clearPushSubscription } from '../services/pushClient';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** Returns the MFA challenge when the account has two-step verification. */
  login: (email: string, password: string) => Promise<LoginResult>;
  completeMfa: (mfaToken: string, code: string) => Promise<void>;
  /** Replaces the stored user (profile changes, MFA enabled…). */
  updateUser: (user: User) => void;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Session = HttpOnly cookie (expiry kept in localStorage) or a legacy token until it expires
    const storedUser = authService.getCurrentUser();
    if (storedUser && hasLiveSession()) {
      setUser(storedUser);
    } else if (storedUser) {
      console.warn('Stored session is expired, clearing it');
      authService.logout();
    }
    setIsLoading(false);
  }, []);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const result = await authService.login(email, password);
      if ('user' in result) setUser(result.user);
      return result;
    } catch (error) {
      console.error("Login failed", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const completeMfa = async (mfaToken: string, code: string) => {
    const { user: u } = await authService.verifyMfa(mfaToken, code);
    setUser(u);
  };

  const updateUser = (u: User) => {
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
  };

  const logout = () => {
    authService.logout();
    clearPushSubscription();
    setUser(null);
  };

  useEffect(() => {
    if (!user) return;

    ensurePushSubscription().catch((err) => {
      console.warn('Push subscription failed or skipped:', err);
    });
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, completeMfa, updateUser, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};