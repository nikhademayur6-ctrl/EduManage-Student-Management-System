import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldAlert, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, EduManageLogo, GlassCard, Input, Select } from '../ui/Primitives';
import type { ClassRoom, Department } from '../../types/edumanage';

export type AuthViewMode = 'login' | 'register' | 'forgot' | 'reset' | 'unauthorized';

export function AuthPages({
  mode,
  onChangeMode,
  onBackHome,
  onSuccess,
}: {
  mode: AuthViewMode;
  onChangeMode: (m: AuthViewMode) => void;
  onBackHome: () => void;
  onSuccess: () => void;
}) {
  const { login, register } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('admin@edumanage.edu');
  const [password, setPassword] = useState('Admin@1234');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [departmentId, setDepartmentId] = useState('');
  const [classId, setClassId] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [allowSelfReg, setAllowSelfReg] = useState(true);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);

  useEffect(() => {
    fetch('/api/public/institution')
      .then((r) => r.json())
      .then((d) => {
        setAllowSelfReg(d.allowSelfRegistration ?? true);
        if (Array.isArray(d.departments)) {
          setDepartments(d.departments);
          if (d.departments[0]) setDepartmentId(d.departments[0].id);
        }
        if (Array.isArray(d.classes)) {
          setClasses(d.classes);
          if (d.classes[0]) setClassId(d.classes[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      showToast(`Welcome back, ${user?.fullName || 'User'}`, 'success');
      onSuccess();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await register({
        fullName,
        email,
        password,
        phone,
        role,
        departmentId,
        classId,
      });
      showToast(`Account created for ${user?.fullName || 'User'}`, 'success');
      onSuccess();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPreviewResetCode(data.previewResetCode || null);
      if (data.previewResetCode) setResetToken(data.previewResetCode);
      showToast(data.message, 'info');
      onChangeMode('reset');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token: resetToken, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast('Password updated! Please sign in.', 'success');
      setPassword(newPassword);
      onChangeMode('login');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reset failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (rolePreset: 'ADMIN' | 'TEACHER' | 'STUDENT') => {
    if (rolePreset === 'ADMIN') {
      setEmail('admin@edumanage.edu');
      setPassword('Admin@1234');
    } else if (rolePreset === 'TEACHER') {
      setEmail('teacher@edumanage.edu');
      setPassword('Teacher@1234');
    } else {
      setEmail('student@edumanage.edu');
      setPassword('Student@1234');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#050811] via-[#0B1120] to-[#070B16] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto pt-4 flex items-center justify-between">
        <button
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>
        <EduManageLogo />
      </div>

      <div className="max-w-md w-full mx-auto my-8">
        {mode === 'unauthorized' ? (
          <GlassCard className="p-8 text-center space-y-4">
            <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
            <h1 className="font-display text-2xl font-bold text-white">Unauthorized Access</h1>
            <p className="text-sm text-slate-300">
              Your current role does not have permission to access this module. Please sign in with
              an authorized institutional account.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Button onClick={() => onChangeMode('login')}>Go to Sign In</Button>
              <Button variant="secondary" onClick={onBackHome}>
                Return Home
              </Button>
            </div>
          </GlassCard>
        ) : mode === 'login' ? (
          <GlassCard className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-white">Sign in to EduManage</h1>
              <p className="text-sm text-slate-400">
                Access your Admin, Teacher, or Student portal.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">Demo Portal Accounts</div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('ADMIN')}
                  className="px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:border-indigo-400/60 transition-colors"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('TEACHER')}
                  className="px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/60 transition-colors"
                >
                  Teacher
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('STUDENT')}
                  className="px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:border-emerald-400/60 transition-colors"
                >
                  Student
                </button>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Institutional Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@edumanage.edu"
              />
              <Input
                label="Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => onChangeMode('forgot')}
                  className="text-cyan-300 hover:text-cyan-200"
                >
                  Forgot password?
                </button>
                {allowSelfReg && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmail('');
                      setPassword('');
                      onChangeMode('register');
                    }}
                    className="text-slate-300 hover:text-white"
                  >
                    Create account
                  </button>
                )}
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <Lock className="w-4 h-4" />
                {loading ? 'Authenticating...' : 'Sign In'}
              </Button>
            </form>
          </GlassCard>
        ) : mode === 'register' ? (
          <GlassCard className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">Create Account</h1>
              <p className="text-sm text-slate-400">
                Register a Student or Faculty portal account.
              </p>
            </div>
            {!allowSelfReg ? (
              <div className="space-y-4">
                <p className="text-sm text-amber-300">
                  Self-registration is currently disabled by your institution administrator.
                </p>
                <Button variant="secondary" onClick={() => onChangeMode('login')}>
                  Back to Sign In
                </Button>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <Input
                  label="Full Name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Patel"
                />
                <Input
                  label="Email Address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@edumanage.edu"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 234-5678"
                  />
                  <Select
                    label="Role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'STUDENT' | 'TEACHER')}
                  >
                    <option value="STUDENT">Student</option>
                    <option value="TEACHER">Teacher</option>
                  </Select>
                </div>
                {role === 'STUDENT' && classes.length > 0 && (
                  <Select
                    label="Class Enrollment"
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}-{c.section} (Sem {c.semester})
                      </option>
                    ))}
                  </Select>
                )}
                {role === 'TEACHER' && departments.length > 0 && (
                  <Select
                    label="Department"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                )}
                <Input
                  label="Password (min 8 characters)"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  <UserPlus className="w-4 h-4" />
                  {loading ? 'Creating Account...' : 'Register'}
                </Button>
                <div className="text-center text-xs text-slate-400">
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => onChangeMode('login')}
                    className="text-cyan-300 hover:text-cyan-200"
                  >
                    Sign in
                  </button>
                </div>
              </form>
            )}
          </GlassCard>
        ) : mode === 'forgot' ? (
          <GlassCard className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">Forgot Password</h1>
              <p className="text-sm text-slate-400">
                Enter your email to generate a 15-minute password reset verification code.
              </p>
            </div>
            <form onSubmit={handleForgot} className="space-y-4">
              <Input
                label="Account Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" className="w-full" disabled={loading}>
                <KeyRound className="w-4 h-4" />
                {loading ? 'Generating Code...' : 'Request Reset Code'}
              </Button>
              <button
                type="button"
                onClick={() => onChangeMode('login')}
                className="w-full text-center text-xs text-slate-400 hover:text-white"
              >
                Return to Sign In
              </button>
            </form>
          </GlassCard>
        ) : (
          <GlassCard className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">Reset Password</h1>
              <p className="text-sm text-slate-400">
                Enter the verification code and choose a new password.
              </p>
            </div>
            {previewResetCode && (
              <div className="p-3 rounded-xl bg-indigo-950/60 border border-indigo-400/30 text-xs text-indigo-200">
                Preview verification code: <span className="font-mono font-bold">{previewResetCode}</span>
              </div>
            )}
            <form onSubmit={handleReset} className="space-y-4">
              <Input
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Verification Code"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
              />
              <Input
                label="New Password (min 8 chars)"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Resetting...' : 'Reset Password'}
              </Button>
            </form>
          </GlassCard>
        )}
      </div>

      <footer className="text-center text-xs text-slate-500 pb-2">
        © 2026 EduManage. Designed &amp; Developed by Mayur Nikhade. All Rights Reserved.
      </footer>
    </div>
  );
}
