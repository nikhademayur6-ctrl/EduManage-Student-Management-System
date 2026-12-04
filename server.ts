import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  computeGrade,
  EduManageDatabase,
  generateId,
  getStorageDiagnostics,
  getStorageMode,
  hashPassword,
  loadDatabase,
  saveDatabase,
  signSessionToken,
  stripSensitiveUser,
  verifyPassword,
  verifySessionToken,
} from './server/store.ts';
import type {
  AttendanceStatus,
  ExamResult,
  UserRole,
} from './src/types/edumanage.ts';

interface AuthRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    role: UserRole;
    fullName: string;
  };
}

// In-memory rate limiter for auth endpoints
const authRateWindow = new Map<string, { count: number; resetAt: number }>();
function authRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = authRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    authRateWindow.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (entry.count >= 40) {
    return res.status(429).json({ error: 'Too many authentication requests. Please wait a minute and try again.' });
  }
  entry.count += 1;
  next();
}

function isSafePhotoUrl(url?: string): boolean {
  if (!url) return true;
  if (url.startsWith('/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length <= 2_800_000;
  }
  return false;
}

function addAudit(
  db: EduManageDatabase,
  actorEmail: string,
  userId: string | undefined,
  action: string,
  entity: string,
  entityId: string | undefined,
  details: string
) {
  db.auditLogs.unshift({
    id: generateId('aud'),
    userId,
    actorEmail,
    action,
    entity,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
}

function getTeacherForUser(db: EduManageDatabase, userId: string) {
  return db.teachers.find((t) => t.userId === userId);
}

function getStudentForUser(db: EduManageDatabase, userId: string) {
  return db.students.find((s) => s.userId === userId);
}

function getTeacherAssignedClassIds(db: EduManageDatabase, teacherId: string): Set<string> {
  const ids = new Set<string>();
  db.classes.forEach((c) => {
    if (c.classTeacherId === teacherId) ids.add(c.id);
  });
  const subjectIds = new Set(db.subjects.filter((s) => s.teacherId === teacherId).map((s) => s.id));
  db.timetables.forEach((t) => {
    if (t.teacherId === teacherId || subjectIds.has(t.subjectId)) ids.add(t.classId);
  });
  db.assignments.forEach((a) => {
    if (a.teacherId === teacherId) ids.add(a.classId);
  });
  return ids;
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Session expired or invalid' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.id === payload.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Account inactive or not found' });
    }
    req.authUser = {
      id: user.id,
      email: user.email,
      role: user.roleName,
      fullName: user.fullName,
    };
    next();
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Authentication verification failed' });
  }
}

function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || !allowed.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient role permissions' });
    }
    next();
  };
}

function timeToMinutes(t: string): number {
  const [hh, mm] = t.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  return a1 < b2 && b1 < a2;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Basic security headers (never set X-Frame-Options because preview runs inside AI Studio iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --------------------------------------------------------------------------
  // PUBLIC ROUTES
  // --------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ...getStorageDiagnostics() });
  });

  app.get('/api/public/institution', async (_req, res) => {
    try {
      const db = await loadDatabase();
      res.json({
        institutionName: db.settings.institutionName,
        allowSelfRegistration: db.settings.allowSelfRegistration,
        departmentsCount: db.departments.length,
        coursesCount: db.courses.length,
        studentsCount: db.students.length,
        teachersCount: db.teachers.length,
        departments: db.departments,
        classes: db.classes,
        courses: db.courses,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to load institution metadata' });
    }
  });

  app.post('/api/contact', async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(150),
      institution: z.string().trim().min(2).max(150),
      message: z.string().trim().min(10).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid inquiry fields' });
    }
    const db = await loadDatabase();
    const inquiry = {
      id: generateId('inq'),
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    db.contactInquiries.unshift(inquiry);
    await saveDatabase(db);
    res.status(201).json({ message: 'Your inquiry has been received. Our team will respond shortly.' });
  });

  // --------------------------------------------------------------------------
  // AUTHENTICATION ROUTES
  // --------------------------------------------------------------------------
  app.post('/api/auth/login', authRateLimit, async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email(),
      password: z.string().min(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is currently deactivated. Contact administrator.' });
    }
    const token = signSessionToken({ userId: user.id, email: user.email, role: user.roleName });
    addAudit(db, user.email, user.id, 'LOGIN', 'User', user.id, `${user.roleName} signed in`);
    await saveDatabase(db);
    res.json({
      token,
      user: stripSensitiveUser(user),
    });
  });

  app.post('/api/auth/register', authRateLimit, async (req, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(150),
      password: z.string().min(8).max(100),
      phone: z.string().trim().min(6).max(30).optional(),
      role: z.enum(['STUDENT', 'TEACHER']).default('STUDENT'),
      departmentId: z.string().optional(),
      classId: z.string().optional(),
      guardianName: z.string().trim().optional(),
      guardianContact: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    }
    const db = await loadDatabase();
    if (!db.settings.allowSelfRegistration) {
      return res.status(403).json({ error: 'Self-registration is disabled by the institution administrator.' });
    }
    const exists = db.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (exists) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const userId = generateId('usr');
    const roleRecord = db.roles.find((r) => r.name === parsed.data.role)!;
    const newUser = {
      id: userId,
      email: parsed.data.email.toLowerCase(),
      passwordHash: hashPassword(parsed.data.password),
      fullName: parsed.data.fullName,
      roleName: parsed.data.role as UserRole,
      roleId: roleRecord.id,
      phone: parsed.data.phone || '',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    const deptId = parsed.data.departmentId || db.departments[0]?.id || 'dept_cs';
    if (parsed.data.role === 'STUDENT') {
      const cls = db.classes.find((c) => c.id === parsed.data.classId) || db.classes[0];
      const nextNum = db.students.length + 1;
      const stuId = generateId('stu');
      db.students.push({
        id: stuId,
        studentCode: `EDU-2026-${String(nextNum).padStart(3, '0')}`,
        userId,
        fullName: newUser.fullName,
        email: newUser.email,
        phone: parsed.data.phone || '+1 (555) 000-0000',
        dateOfBirth: '2005-01-15',
        gender: 'OTHER',
        address: 'Campus Residence',
        admissionDate: new Date().toISOString().slice(0, 10),
        rollNumber: `${cls.name.replace('-', '')}-${String(nextNum).padStart(2, '0')}`,
        guardianName: parsed.data.guardianName || 'Guardian On File',
        guardianContact: parsed.data.guardianContact || '+1 (555) 000-0001',
        status: 'ACTIVE',
        departmentId: cls.departmentId,
        courseId: cls.courseId,
        classId: cls.id,
        academicYearId: cls.academicYearId,
      });
    } else {
      const nextNum = db.teachers.length + 1;
      db.teachers.push({
        id: generateId('tch'),
        teacherCode: `FAC-${1000 + nextNum}`,
        userId,
        fullName: newUser.fullName,
        email: newUser.email,
        contactNumber: parsed.data.phone || '+1 (555) 000-0000',
        qualification: 'Masters Degree',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentStatus: 'ACTIVE',
        departmentId: deptId,
      });
    }

    addAudit(db, newUser.email, userId, 'REGISTER', 'User', userId, `Registered as ${parsed.data.role}`);
    await saveDatabase(db);
    const token = signSessionToken({ userId: newUser.id, email: newUser.email, role: newUser.roleName });
    res.status(201).json({ token, user: stripSensitiveUser(newUser) });
  });

  app.post('/api/auth/forgot-password', authRateLimit, async (req, res) => {
    const schema = z.object({ email: z.string().trim().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    let resetCode: string | undefined;
    if (user) {
      resetCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      user.resetToken = resetCode;
      user.resetTokenExpiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      addAudit(db, user.email, user.id, 'REQUEST_PASSWORD_RESET', 'User', user.id, 'Generated password reset code');
      await saveDatabase(db);
    }
    res.json({
      message: 'If an account matches that email, a password reset verification code has been issued.',
      previewResetCode: process.env.SMTP_HOST ? undefined : resetCode,
    });
  });

  app.post('/api/auth/reset-password', authRateLimit, async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email(),
      token: z.string().trim().min(4),
      newPassword: z.string().min(8).max(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset parameters' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (
      !user ||
      !user.resetToken ||
      user.resetToken !== parsed.data.token.toUpperCase() ||
      !user.resetTokenExpiry ||
      new Date(user.resetTokenExpiry).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Invalid or expired reset verification code' });
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    user.resetToken = undefined;
    user.resetTokenExpiry = undefined;
    addAudit(db, user.email, user.id, 'RESET_PASSWORD', 'User', user.id, 'Completed password reset');
    await saveDatabase(db);
    res.json({ message: 'Password updated successfully. You may now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    const student = getStudentForUser(db, user.id);
    const teacher = getTeacherForUser(db, user.id);
    res.json({
      user: stripSensitiveUser(user),
      student,
      teacher,
      settings: db.settings,
    });
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().max(30).optional(),
      avatarUrl: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    }
    if (!isSafePhotoUrl(parsed.data.avatarUrl)) {
      return res.status(400).json({ error: 'Invalid image format or file too large (max 2MB PNG/JPG/WebP)' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    user.fullName = parsed.data.fullName;
    if (parsed.data.phone !== undefined) user.phone = parsed.data.phone;
    if (parsed.data.avatarUrl !== undefined) user.avatarUrl = parsed.data.avatarUrl;

    const stu = getStudentForUser(db, user.id);
    if (stu) {
      stu.fullName = parsed.data.fullName;
      if (parsed.data.phone) stu.phone = parsed.data.phone;
      if (parsed.data.avatarUrl !== undefined) stu.photoUrl = parsed.data.avatarUrl;
    }
    const tch = getTeacherForUser(db, user.id);
    if (tch) {
      tch.fullName = parsed.data.fullName;
      if (parsed.data.phone) tch.contactNumber = parsed.data.phone;
      if (parsed.data.avatarUrl !== undefined) tch.photoUrl = parsed.data.avatarUrl;
    }
    addAudit(db, user.email, user.id, 'UPDATE_PROFILE', 'User', user.id, 'Updated user profile');
    await saveDatabase(db);
    res.json({ user: stripSensitiveUser(user) });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      currentPassword: z.string().min(4),
      newPassword: z.string().min(8).max(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    const db = await loadDatabase();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    addAudit(db, user.email, user.id, 'CHANGE_PASSWORD', 'User', user.id, 'Changed account password');
    await saveDatabase(db);
    res.json({ message: 'Password changed successfully' });
  });

  // --------------------------------------------------------------------------
  // DASHBOARD & ANALYTICS
  // --------------------------------------------------------------------------
  app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const role = req.authUser!.role;
    const today = new Date().toISOString().slice(0, 10);

    if (role === 'ADMIN') {
      const todayAtt = db.attendance.filter((a) => a.date === today);
      const fallbackAttDate = todayAtt.length > 0 ? today : db.attendance[db.attendance.length - 1]?.date || today;
      const latestDayAtt = db.attendance.filter((a) => a.date === fallbackAttDate);
      const presentCount = latestDayAtt.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
      const todayAttendancePct = latestDayAtt.length > 0 ? Math.round((presentCount / latestDayAtt.length) * 100) : 0;

      const totalRevenue = db.studentFees.reduce((sum, f) => sum + f.paidAmount, 0);
      const pendingFees = db.studentFees.reduce((sum, f) => sum + Math.max(0, f.totalAmount - f.paidAmount), 0);
      const upcomingExams = db.examinations.filter((e) => e.status === 'UPCOMING' || e.status === 'ONGOING').length;

      // Department distribution
      const departmentDist = db.departments.map((d) => ({
        name: d.code,
        fullName: d.name,
        students: db.students.filter((s) => s.departmentId === d.id).length,
        teachers: db.teachers.filter((t) => t.departmentId === d.id).length,
      }));

      // Gender distribution
      const genderDist = [
        { name: 'Male', value: db.students.filter((s) => s.gender === 'MALE').length },
        { name: 'Female', value: db.students.filter((s) => s.gender === 'FEMALE').length },
        { name: 'Other', value: db.students.filter((s) => s.gender === 'OTHER').length },
      ].filter((g) => g.value > 0);

      // Attendance trend by date
      const dates = Array.from(new Set(db.attendance.map((a) => a.date))).sort().slice(-7);
      const attendanceTrend = dates.map((dt) => {
        const rows = db.attendance.filter((a) => a.date === dt);
        const pres = rows.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
        return {
          date: dt.slice(5),
          rate: rows.length ? Math.round((pres / rows.length) * 100) : 0,
          present: pres,
          absent: rows.filter((r) => r.status === 'ABSENT').length,
        };
      });

      // Academic performance by subject
      const performanceChart = db.subjects.map((sub) => {
        const resRows = db.examResults.filter((r) => r.subjectId === sub.id);
        const avg = resRows.length
          ? Math.round(resRows.reduce((acc, r) => acc + r.percentage, 0) / resRows.length)
          : 0;
        return { subject: sub.code, average: avg };
      }).filter((x) => x.average > 0);

      // Fee collection vs pending by course
      const feeChart = db.courses.map((c) => {
        const stuIds = new Set(db.students.filter((s) => s.courseId === c.id).map((s) => s.id));
        const fees = db.studentFees.filter((f) => stuIds.has(f.studentId));
        return {
          name: c.code,
          collected: fees.reduce((s, f) => s + f.paidAmount, 0),
          pending: fees.reduce((s, f) => s + Math.max(0, f.totalAmount - f.paidAmount), 0),
        };
      });

      // Enrollment growth chart
      const enrollmentChart = [
        { month: 'May', students: Math.max(4, db.students.length - 5) },
        { month: 'Jun', students: Math.max(5, db.students.length - 4) },
        { month: 'Jul', students: Math.max(6, db.students.length - 2) },
        { month: 'Aug', students: Math.max(8, db.students.length - 1) },
        { month: 'Sep', students: db.students.length },
      ];

      const recentPayments = db.studentFees
        .flatMap((sf) =>
          sf.payments.map((p) => {
            const stu = db.students.find((s) => s.id === sf.studentId);
            return { ...p, studentName: stu?.fullName || 'Student' };
          })
        )
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
        .slice(0, 5);

      return res.json({
        role,
        stats: {
          totalStudents: db.students.length,
          totalTeachers: db.teachers.length,
          totalClasses: db.classes.length,
          totalCourses: db.courses.length,
          todayAttendancePct,
          pendingFees,
          totalRevenue,
          upcomingExams,
        },
        charts: {
          departmentDist,
          genderDist,
          attendanceTrend,
          performanceChart,
          feeChart,
          enrollmentChart,
        },
        recent: {
          students: [...db.students].slice(-5).reverse(),
          payments: recentPayments,
          announcements: db.announcements.slice(0, 4),
          auditLogs: db.auditLogs.slice(0, 6),
        },
      });
    }

    if (role === 'TEACHER') {
      const teacher = getTeacherForUser(db, req.authUser!.id);
      if (!teacher) return res.status(404).json({ error: 'Teacher profile not found' });
      const assignedClassIds = getTeacherAssignedClassIds(db, teacher.id);
      const myClasses = db.classes.filter((c) => assignedClassIds.has(c.id));
      const myStudents = db.students.filter((s) => assignedClassIds.has(s.classId));
      const mySubjects = db.subjects.filter((s) => s.teacherId === teacher.id);
      const myTimetable = db.timetables.filter((t) => t.teacherId === teacher.id);
      const myAssignments = db.assignments.filter((a) => a.teacherId === teacher.id);
      const myExams = db.examinations.filter((e) => assignedClassIds.has(e.classId));
      const announcements = db.announcements.filter((a) => a.targetRole === 'ALL' || a.targetRole === 'TEACHER');

      return res.json({
        role,
        teacher,
        stats: {
          assignedClasses: myClasses.length,
          assignedStudents: myStudents.length,
          assignedSubjects: mySubjects.length,
          activeAssignments: myAssignments.length,
          upcomingExams: myExams.filter((e) => e.status !== 'PUBLISHED').length,
        },
        myClasses,
        mySubjects,
        myTimetable,
        myAssignments,
        announcements: announcements.slice(0, 5),
      });
    }

    // STUDENT DASHBOARD (Strictly scoped to self)
    const student = getStudentForUser(db, req.authUser!.id);
    if (!student) return res.status(404).json({ error: 'Student profile not found' });
    const myAtt = db.attendance.filter((a) => a.studentId === student.id);
    const presentDays = myAtt.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length;
    const attendancePct = myAtt.length ? Math.round((presentDays / myAtt.length) * 100) : 100;
    const myPublishedResults = db.examResults.filter((r) => r.studentId === student.id && r.published);
    const avgPct = myPublishedResults.length
      ? Number((myPublishedResults.reduce((s, r) => s + r.percentage, 0) / myPublishedResults.length).toFixed(1))
      : 0;
    const myFees = db.studentFees.filter((f) => f.studentId === student.id);
    const pendingFeeBalance = myFees.reduce((s, f) => s + Math.max(0, f.totalAmount - f.paidAmount), 0);
    const myTimetable = db.timetables.filter((t) => t.classId === student.classId);
    const myAssignments = db.assignments.filter((a) => a.classId === student.classId);
    const mySubmissions = db.submissions.filter((s) => s.studentId === student.id);
    const myExams = db.examinations.filter((e) => e.classId === student.classId);
    const announcements = db.announcements.filter(
      (a) => a.targetRole === 'ALL' || a.targetRole === 'STUDENT' || (a.targetRole === 'CLASS' && a.targetClassId === student.classId)
    );

    res.json({
      role,
      student,
      stats: {
        attendancePct,
        totalClassesAttended: presentDays,
        totalSessions: myAtt.length,
        averageScore: avgPct,
        pendingFeeBalance,
        pendingAssignments: myAssignments.filter((a) => !mySubmissions.some((s) => s.assignmentId === a.id)).length,
        upcomingExams: myExams.filter((e) => e.status === 'UPCOMING').length,
      },
      myPublishedResults,
      myFees,
      myTimetable,
      myAssignments,
      mySubmissions,
      myExams,
      announcements: announcements.slice(0, 5),
    });
  });

  // --------------------------------------------------------------------------
  // STUDENTS MODULE
  // --------------------------------------------------------------------------
  app.get('/api/students', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    let list = [...db.students];
    if (req.authUser!.role === 'STUDENT') {
      list = list.filter((s) => s.userId === req.authUser!.id);
    } else if (req.authUser!.role === 'TEACHER') {
      const teacher = getTeacherForUser(db, req.authUser!.id);
      const classIds = teacher ? getTeacherAssignedClassIds(db, teacher.id) : new Set<string>();
      list = list.filter((s) => classIds.has(s.classId));
    }

    const q = String(req.query.q || '').trim().toLowerCase();
    const classId = String(req.query.classId || '');
    const departmentId = String(req.query.departmentId || '');
    const academicYearId = String(req.query.academicYearId || '');

    if (q) {
      list = list.filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q)
      );
    }
    if (classId) list = list.filter((s) => s.classId === classId);
    if (departmentId) list = list.filter((s) => s.departmentId === departmentId);
    if (academicYearId) list = list.filter((s) => s.academicYearId === academicYearId);

    res.json({
      students: list,
      departments: db.departments,
      courses: db.courses,
      classes: db.classes,
      academicYears: db.academicYears,
    });
  });

  app.post('/api/students', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email(),
      phone: z.string().trim().min(6).max(30),
      dateOfBirth: z.string().min(4),
      gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
      address: z.string().trim().min(3).max(250),
      photoUrl: z.string().optional(),
      admissionDate: z.string().min(4),
      departmentId: z.string().min(1),
      courseId: z.string().min(1),
      classId: z.string().min(1),
      academicYearId: z.string().min(1),
      rollNumber: z.string().trim().min(1).max(30),
      guardianName: z.string().trim().min(2).max(100),
      guardianContact: z.string().trim().min(6).max(30),
      status: z.enum(['ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED']).default('ACTIVE'),
      studentCode: z.string().trim().optional(),
      password: z.string().min(6).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student payload' });
    }
    if (!isSafePhotoUrl(parsed.data.photoUrl)) {
      return res.status(400).json({ error: 'Invalid photo format or size exceeds 2MB' });
    }
    const db = await loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase())) {
      return res.status(409).json({ error: 'Email is already registered in the system' });
    }
    if (db.students.some((s) => s.classId === parsed.data.classId && s.rollNumber === parsed.data.rollNumber)) {
      return res.status(409).json({ error: 'Roll number already exists in this class' });
    }

    const userId = generateId('usr');
    const roleRecord = db.roles.find((r) => r.name === 'STUDENT')!;
    db.users.push({
      id: userId,
      email: parsed.data.email.toLowerCase(),
      passwordHash: hashPassword(parsed.data.password || 'Student@1234'),
      fullName: parsed.data.fullName,
      roleName: 'STUDENT',
      roleId: roleRecord.id,
      avatarUrl: parsed.data.photoUrl,
      phone: parsed.data.phone,
      isActive: true,
      createdAt: new Date().toISOString(),
    });

    const studentCode =
      parsed.data.studentCode || `EDU-2026-${String(db.students.length + 1).padStart(3, '0')}`;
    const student = {
      id: generateId('stu'),
      studentCode,
      userId,
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone,
      dateOfBirth: parsed.data.dateOfBirth,
      gender: parsed.data.gender,
      address: parsed.data.address,
      photoUrl: parsed.data.photoUrl,
      admissionDate: parsed.data.admissionDate,
      rollNumber: parsed.data.rollNumber,
      guardianName: parsed.data.guardianName,
      guardianContact: parsed.data.guardianContact,
      status: parsed.data.status,
      departmentId: parsed.data.departmentId,
      courseId: parsed.data.courseId,
      classId: parsed.data.classId,
      academicYearId: parsed.data.academicYearId,
    };
    db.students.push(student);

    // Auto-assign course fee structure if applicable
    const feeStruct = db.feeStructures.find((f) => f.courseId === student.courseId);
    if (feeStruct) {
      db.studentFees.push({
        id: generateId('sfee'),
        studentId: student.id,
        feeStructureId: feeStruct.id,
        title: feeStruct.title,
        totalAmount: feeStruct.amount,
        paidAmount: 0,
        dueDate: feeStruct.dueDate,
        status: 'PENDING',
        payments: [],
      });
    }

    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_STUDENT', 'Student', student.id, `Enrolled ${student.fullName} (${student.studentCode})`);
    await saveDatabase(db);
    res.status(201).json({ student });
  });

  app.patch('/api/students/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().min(6).max(30).optional(),
      dateOfBirth: z.string().optional(),
      gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
      address: z.string().trim().optional(),
      photoUrl: z.string().optional(),
      departmentId: z.string().optional(),
      courseId: z.string().optional(),
      classId: z.string().optional(),
      academicYearId: z.string().optional(),
      rollNumber: z.string().trim().optional(),
      guardianName: z.string().trim().optional(),
      guardianContact: z.string().trim().optional(),
      status: z.enum(['ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid update payload' });
    }
    if (!isSafePhotoUrl(parsed.data.photoUrl)) {
      return res.status(400).json({ error: 'Invalid photo format' });
    }
    const db = await loadDatabase();
    const stu = db.students.find((s) => s.id === req.params.id);
    if (!stu) return res.status(404).json({ error: 'Student not found' });

    Object.assign(stu, parsed.data);
    const usr = db.users.find((u) => u.id === stu.userId);
    if (usr) {
      if (parsed.data.fullName) usr.fullName = parsed.data.fullName;
      if (parsed.data.phone) usr.phone = parsed.data.phone;
      if (parsed.data.photoUrl !== undefined) usr.avatarUrl = parsed.data.photoUrl;
    }
    addAudit(db, req.authUser!.email, req.authUser!.id, 'UPDATE_STUDENT', 'Student', stu.id, `Updated student ${stu.fullName}`);
    await saveDatabase(db);
    res.json({ student: stu });
  });

  app.delete('/api/students/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const stu = db.students.find((s) => s.id === req.params.id);
    if (!stu) return res.status(404).json({ error: 'Student not found' });
    db.students = db.students.filter((s) => s.id !== stu.id);
    db.users = db.users.filter((u) => u.id !== stu.userId);
    db.attendance = db.attendance.filter((a) => a.studentId !== stu.id);
    db.examResults = db.examResults.filter((r) => r.studentId !== stu.id);
    db.studentFees = db.studentFees.filter((f) => f.studentId !== stu.id);
    db.submissions = db.submissions.filter((sub) => sub.studentId !== stu.id);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'DELETE_STUDENT', 'Student', stu.id, `Removed student ${stu.fullName}`);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // TEACHERS MODULE
  // --------------------------------------------------------------------------
  app.get('/api/teachers', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const departmentId = String(req.query.departmentId || '');
    let list = [...db.teachers];
    if (q) {
      list = list.filter(
        (t) =>
          t.fullName.toLowerCase().includes(q) ||
          t.teacherCode.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          t.qualification.toLowerCase().includes(q)
      );
    }
    if (departmentId) list = list.filter((t) => t.departmentId === departmentId);

    const enriched = list.map((t) => ({
      ...t,
      subjects: db.subjects.filter((s) => s.teacherId === t.id),
      classes: db.classes.filter((c) => c.classTeacherId === t.id),
      timetableCount: db.timetables.filter((tt) => tt.teacherId === t.id).length,
    }));

    res.json({
      teachers: enriched,
      departments: db.departments,
      subjects: db.subjects,
      classes: db.classes,
    });
  });

  app.post('/api/teachers', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email(),
      contactNumber: z.string().trim().min(6).max(30),
      qualification: z.string().trim().min(2).max(150),
      departmentId: z.string().min(1),
      joiningDate: z.string().min(4),
      employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'RESIGNED']).default('ACTIVE'),
      photoUrl: z.string().optional(),
      assignedSubjectIds: z.array(z.string()).optional(),
      assignedClassIds: z.array(z.string()).optional(),
      password: z.string().min(6).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid teacher data' });
    }
    if (!isSafePhotoUrl(parsed.data.photoUrl)) {
      return res.status(400).json({ error: 'Invalid photo format' });
    }
    const db = await loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase())) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const userId = generateId('usr');
    const roleRecord = db.roles.find((r) => r.name === 'TEACHER')!;
    db.users.push({
      id: userId,
      email: parsed.data.email.toLowerCase(),
      passwordHash: hashPassword(parsed.data.password || 'Teacher@1234'),
      fullName: parsed.data.fullName,
      roleName: 'TEACHER',
      roleId: roleRecord.id,
      avatarUrl: parsed.data.photoUrl,
      phone: parsed.data.contactNumber,
      isActive: true,
      createdAt: new Date().toISOString(),
    });

    const teacher = {
      id: generateId('tch'),
      teacherCode: `FAC-${1001 + db.teachers.length}`,
      userId,
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      contactNumber: parsed.data.contactNumber,
      qualification: parsed.data.qualification,
      joiningDate: parsed.data.joiningDate,
      photoUrl: parsed.data.photoUrl,
      employmentStatus: parsed.data.employmentStatus,
      departmentId: parsed.data.departmentId,
    };
    db.teachers.push(teacher);

    if (parsed.data.assignedSubjectIds?.length) {
      db.subjects.forEach((s) => {
        if (parsed.data.assignedSubjectIds!.includes(s.id)) s.teacherId = teacher.id;
      });
    }
    if (parsed.data.assignedClassIds?.length) {
      db.classes.forEach((c) => {
        if (parsed.data.assignedClassIds!.includes(c.id)) c.classTeacherId = teacher.id;
      });
    }

    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_TEACHER', 'Teacher', teacher.id, `Added faculty ${teacher.fullName}`);
    await saveDatabase(db);
    res.status(201).json({ teacher });
  });

  app.patch('/api/teachers/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      contactNumber: z.string().trim().optional(),
      qualification: z.string().trim().optional(),
      departmentId: z.string().optional(),
      employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'RESIGNED']).optional(),
      photoUrl: z.string().optional(),
      assignedSubjectIds: z.array(z.string()).optional(),
      assignedClassIds: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid teacher update' });
    const db = await loadDatabase();
    const tch = db.teachers.find((t) => t.id === req.params.id);
    if (!tch) return res.status(404).json({ error: 'Teacher not found' });

    const { assignedSubjectIds, assignedClassIds, ...rest } = parsed.data;
    Object.assign(tch, rest);
    if (assignedSubjectIds) {
      db.subjects.forEach((s) => {
        if (assignedSubjectIds.includes(s.id)) s.teacherId = tch.id;
        else if (s.teacherId === tch.id) s.teacherId = undefined;
      });
    }
    if (assignedClassIds) {
      db.classes.forEach((c) => {
        if (assignedClassIds.includes(c.id)) c.classTeacherId = tch.id;
        else if (c.classTeacherId === tch.id) c.classTeacherId = undefined;
      });
    }
    addAudit(db, req.authUser!.email, req.authUser!.id, 'UPDATE_TEACHER', 'Teacher', tch.id, `Updated faculty ${tch.fullName}`);
    await saveDatabase(db);
    res.json({ teacher: tch });
  });

  app.delete('/api/teachers/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const tch = db.teachers.find((t) => t.id === req.params.id);
    if (!tch) return res.status(404).json({ error: 'Teacher not found' });
    db.teachers = db.teachers.filter((t) => t.id !== tch.id);
    db.users = db.users.filter((u) => u.id !== tch.userId);
    db.subjects.forEach((s) => {
      if (s.teacherId === tch.id) s.teacherId = undefined;
    });
    db.classes.forEach((c) => {
      if (c.classTeacherId === tch.id) c.classTeacherId = undefined;
    });
    addAudit(db, req.authUser!.email, req.authUser!.id, 'DELETE_TEACHER', 'Teacher', tch.id, `Removed faculty ${tch.fullName}`);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // ACADEMICS: DEPARTMENTS, COURSES, CLASSES, SUBJECTS, ACADEMIC YEARS
  // --------------------------------------------------------------------------
  app.get('/api/academics', requireAuth, async (_req, res) => {
    const db = await loadDatabase();
    res.json({
      academicYears: db.academicYears,
      departments: db.departments,
      courses: db.courses,
      classes: db.classes,
      subjects: db.subjects,
      teachers: db.teachers,
      studentsCountByClass: db.classes.reduce<Record<string, number>>((acc, c) => {
        acc[c.id] = db.students.filter((s) => s.classId === c.id).length;
        return acc;
      }, {}),
    });
  });

  app.post('/api/departments', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).max(12),
      name: z.string().trim().min(2).max(100),
      headName: z.string().trim().min(2).max(100),
      description: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid department' });
    const db = await loadDatabase();
    if (db.departments.some((d) => d.code.toUpperCase() === parsed.data.code.toUpperCase())) {
      return res.status(409).json({ error: 'Department code already exists' });
    }
    const department = {
      id: generateId('dept'),
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      headName: parsed.data.headName,
      description: parsed.data.description || '',
    };
    db.departments.push(department);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_DEPARTMENT', 'Department', department.id, department.name);
    await saveDatabase(db);
    res.status(201).json({ department });
  });

  app.delete('/api/departments/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.departments = db.departments.filter((d) => d.id !== req.params.id);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/courses', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).max(20),
      name: z.string().trim().min(2).max(120),
      credits: z.coerce.number().int().min(10).max(300),
      duration: z.string().trim().min(2).max(50),
      departmentId: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid course' });
    const db = await loadDatabase();
    const course = { id: generateId('crs'), ...parsed.data, code: parsed.data.code.toUpperCase() };
    db.courses.push(course);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_COURSE', 'Course', course.id, course.name);
    await saveDatabase(db);
    res.status(201).json({ course });
  });

  app.delete('/api/courses/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.courses = db.courses.filter((c) => c.id !== req.params.id);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/classes', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(40),
      section: z.string().trim().min(1).max(10),
      semester: z.coerce.number().int().min(1).max(12),
      roomNumber: z.string().trim().min(1).max(40),
      capacity: z.coerce.number().int().min(5).max(300),
      departmentId: z.string().min(1),
      courseId: z.string().min(1),
      academicYearId: z.string().min(1),
      classTeacherId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid class data' });
    const db = await loadDatabase();
    const classRoom = { id: generateId('cls'), ...parsed.data };
    db.classes.push(classRoom);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_CLASS', 'Class', classRoom.id, `${classRoom.name}-${classRoom.section}`);
    await saveDatabase(db);
    res.status(201).json({ classRoom });
  });

  app.delete('/api/classes/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.classes = db.classes.filter((c) => c.id !== req.params.id);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/subjects', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).max(20),
      name: z.string().trim().min(2).max(120),
      credits: z.coerce.number().int().min(1).max(12),
      courseId: z.string().min(1),
      teacherId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid subject data' });
    const db = await loadDatabase();
    const subject = { id: generateId('sub'), ...parsed.data, code: parsed.data.code.toUpperCase() };
    db.subjects.push(subject);
    await saveDatabase(db);
    res.status(201).json({ subject });
  });

  app.post('/api/academic-years', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(4).max(30),
      startDate: z.string().min(4),
      endDate: z.string().min(4),
      isCurrent: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid academic year' });
    const db = await loadDatabase();
    if (parsed.data.isCurrent) {
      db.academicYears.forEach((ay) => (ay.isCurrent = false));
    }
    const ay = { id: generateId('ay'), ...parsed.data };
    db.academicYears.push(ay);
    await saveDatabase(db);
    res.status(201).json({ academicYear: ay });
  });

  // --------------------------------------------------------------------------
  // ATTENDANCE MANAGEMENT
  // --------------------------------------------------------------------------
  app.get('/api/attendance', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const role = req.authUser!.role;
    const classId = String(req.query.classId || '');
    const date = String(req.query.date || '');
    const studentId = String(req.query.studentId || '');

    let records = [...db.attendance];
    let classes = [...db.classes];
    let students = [...db.students];

    if (role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      if (!stu) return res.json({ records: [], classes: [], students: [] });
      records = records.filter((r) => r.studentId === stu.id);
      students = [stu];
      classes = classes.filter((c) => c.id === stu.classId);
    } else if (role === 'TEACHER') {
      const tch = getTeacherForUser(db, req.authUser!.id);
      const assigned = tch ? getTeacherAssignedClassIds(db, tch.id) : new Set<string>();
      classes = classes.filter((c) => assigned.has(c.id));
      students = students.filter((s) => assigned.has(s.classId));
      records = records.filter((r) => assigned.has(r.classId));
    }

    if (classId) records = records.filter((r) => r.classId === classId);
    if (date) records = records.filter((r) => r.date === date);
    if (studentId && role !== 'STUDENT') records = records.filter((r) => r.studentId === studentId);

    res.json({ records, classes, students });
  });

  app.post('/api/attendance/bulk', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      classId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      overwrite: z.boolean().default(true),
      entries: z.array(
        z.object({
          studentId: z.string().min(1),
          status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
          remarks: z.string().max(200).optional(),
        })
      ).min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance payload' });

    const db = await loadDatabase();
    const tch = getTeacherForUser(db, req.authUser!.id);
    if (req.authUser!.role === 'TEACHER') {
      if (!tch) return res.status(403).json({ error: 'Teacher profile missing' });
      const assigned = getTeacherAssignedClassIds(db, tch.id);
      if (!assigned.has(parsed.data.classId)) {
        return res.status(403).json({ error: 'You are not assigned to this class session' });
      }
    }

    // Prevent duplicate attendance records for the same student + class + date
    let updatedCount = 0;
    let createdCount = 0;

    for (const entry of parsed.data.entries) {
      const existing = db.attendance.find(
        (a) => a.studentId === entry.studentId && a.classId === parsed.data.classId && a.date === parsed.data.date
      );
      if (existing) {
        if (!parsed.data.overwrite) {
          return res.status(409).json({
            error: `Duplicate attendance record detected for ${parsed.data.date}. Enable update mode to modify existing entries.`,
          });
        }
        existing.status = entry.status as AttendanceStatus;
        existing.remarks = entry.remarks;
        updatedCount++;
      } else {
        db.attendance.push({
          id: generateId('att'),
          date: parsed.data.date,
          status: entry.status as AttendanceStatus,
          remarks: entry.remarks,
          studentId: entry.studentId,
          classId: parsed.data.classId,
          teacherId: tch?.id,
          createdAt: new Date().toISOString(),
        });
        createdCount++;
      }
    }

    addAudit(
      db,
      req.authUser!.email,
      req.authUser!.id,
      'MARK_ATTENDANCE',
      'Attendance',
      parsed.data.classId,
      `Marked ${createdCount} new and updated ${updatedCount} attendance records for ${parsed.data.date}`
    );
    await saveDatabase(db);
    res.json({ createdCount, updatedCount });
  });

  // --------------------------------------------------------------------------
  // EXAMINATIONS & RESULTS
  // --------------------------------------------------------------------------
  app.get('/api/examinations', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const role = req.authUser!.role;
    let exams = [...db.examinations];
    let results = [...db.examResults];
    let classes = [...db.classes];
    let students = [...db.students];

    if (role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      if (!stu) return res.json({ examinations: [], results: [], classes: [], subjects: db.subjects, students: [], gradingScale: db.settings.gradingScale });
      exams = exams.filter((e) => e.classId === stu.classId);
      // Students ONLY see their own published results
      results = results.filter((r) => r.studentId === stu.id && r.published);
      classes = classes.filter((c) => c.id === stu.classId);
      students = [stu];
    } else if (role === 'TEACHER') {
      const tch = getTeacherForUser(db, req.authUser!.id);
      const assigned = tch ? getTeacherAssignedClassIds(db, tch.id) : new Set<string>();
      exams = exams.filter((e) => assigned.has(e.classId));
      classes = classes.filter((c) => assigned.has(c.id));
      students = students.filter((s) => assigned.has(s.classId));
      const stuIds = new Set(students.map((s) => s.id));
      results = results.filter((r) => stuIds.has(r.studentId));
    }

    res.json({
      examinations: exams,
      results,
      classes,
      subjects: db.subjects,
      students,
      gradingScale: db.settings.gradingScale,
    });
  });

  app.post('/api/examinations', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(120),
      examType: z.string().trim().min(2).max(50),
      startDate: z.string().min(4),
      endDate: z.string().min(4),
      classId: z.string().min(1),
      academicYearId: z.string().min(1),
      subjects: z.array(
        z.object({
          subjectId: z.string().min(1),
          examDate: z.string().min(4),
          maxMarks: z.coerce.number().int().min(10).max(500),
          passMarks: z.coerce.number().int().min(1).max(500),
        })
      ).min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exam payload' });
    const db = await loadDatabase();
    const examId = generateId('exam');
    const exam = {
      id: examId,
      title: parsed.data.title,
      examType: parsed.data.examType,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      status: 'UPCOMING' as const,
      classId: parsed.data.classId,
      academicYearId: parsed.data.academicYearId,
      subjects: parsed.data.subjects.map((s) => ({
        id: generateId('exsub'),
        examinationId: examId,
        ...s,
      })),
    };
    db.examinations.push(exam);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_EXAM', 'Examination', exam.id, exam.title);
    await saveDatabase(db);
    res.status(201).json({ examination: exam });
  });

  app.post('/api/examinations/:id/marks', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      examSubjectId: z.string().min(1),
      publish: z.boolean().default(true),
      marks: z.array(
        z.object({
          studentId: z.string().min(1),
          marksObtained: z.coerce.number().min(0),
          remarks: z.string().max(200).optional(),
        })
      ).min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid marks submission' });

    const db = await loadDatabase();
    const exam = db.examinations.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ error: 'Examination not found' });
    const exSub = exam.subjects.find((s) => s.id === parsed.data.examSubjectId);
    if (!exSub) return res.status(404).json({ error: 'Exam subject not found' });

    for (const item of parsed.data.marks) {
      if (item.marksObtained > exSub.maxMarks) {
        return res.status(400).json({ error: `Marks obtained cannot exceed maximum marks (${exSub.maxMarks})` });
      }
      const pct = Number(((item.marksObtained / exSub.maxMarks) * 100).toFixed(2));
      const { grade, passed } = computeGrade(pct, db.settings.gradingScale);
      const finalPass = passed && item.marksObtained >= exSub.passMarks;

      const existing = db.examResults.find(
        (r) => r.examSubjectId === exSub.id && r.studentId === item.studentId
      );
      if (existing) {
        existing.marksObtained = item.marksObtained;
        existing.maxMarks = exSub.maxMarks;
        existing.percentage = pct;
        existing.grade = grade;
        existing.passed = finalPass;
        existing.published = parsed.data.publish;
        existing.remarks = item.remarks;
      } else {
        const resRow: ExamResult = {
          id: generateId('res'),
          examinationId: exam.id,
          examSubjectId: exSub.id,
          subjectId: exSub.subjectId,
          studentId: item.studentId,
          marksObtained: item.marksObtained,
          maxMarks: exSub.maxMarks,
          percentage: pct,
          grade,
          passed: finalPass,
          published: parsed.data.publish,
          remarks: item.remarks,
        };
        db.examResults.push(resRow);
      }

      if (parsed.data.publish) {
        const stu = db.students.find((s) => s.id === item.studentId);
        if (stu) {
          db.notifications.unshift({
            id: generateId('notif'),
            userId: stu.userId,
            title: `Results Published: ${exam.title}`,
            message: `Scored ${item.marksObtained}/${exSub.maxMarks} (${grade})`,
            type: finalPass ? 'SUCCESS' : 'WARNING',
            isRead: false,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    if (parsed.data.publish) {
      exam.status = 'PUBLISHED';
    } else {
      exam.status = 'COMPLETED';
    }

    addAudit(db, req.authUser!.email, req.authUser!.id, 'RECORD_EXAM_MARKS', 'Examination', exam.id, `Updated marks for ${exam.title}`);
    await saveDatabase(db);
    res.json({ ok: true, examStatus: exam.status });
  });

  // --------------------------------------------------------------------------
  // FEES & PAYMENTS
  // --------------------------------------------------------------------------
  app.get('/api/fees', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    let studentFees = [...db.studentFees];
    if (req.authUser!.role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      studentFees = stu ? studentFees.filter((f) => f.studentId === stu.id) : [];
    } else if (req.authUser!.role === 'TEACHER') {
      return res.status(403).json({ error: 'Teachers do not have access to institutional billing' });
    }

    res.json({
      feeStructures: db.feeStructures,
      studentFees,
      students: req.authUser!.role === 'ADMIN' ? db.students : db.students.filter((s) => s.userId === req.authUser!.id),
      courses: db.courses,
      academicYears: db.academicYears,
    });
  });

  app.post('/api/fees/structures', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(120),
      amount: z.coerce.number().positive(),
      dueDate: z.string().min(4),
      frequency: z.string().trim().min(2).max(40),
      courseId: z.string().min(1),
      academicYearId: z.string().min(1),
      assignToEnrolled: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid fee structure' });
    const db = await loadDatabase();
    const feeStructure = {
      id: generateId('fee'),
      title: parsed.data.title,
      amount: parsed.data.amount,
      dueDate: parsed.data.dueDate,
      frequency: parsed.data.frequency,
      courseId: parsed.data.courseId,
      academicYearId: parsed.data.academicYearId,
    };
    db.feeStructures.push(feeStructure);

    let assignedCount = 0;
    if (parsed.data.assignToEnrolled) {
      db.students
        .filter((s) => s.courseId === parsed.data.courseId)
        .forEach((stu) => {
          db.studentFees.push({
            id: generateId('sfee'),
            studentId: stu.id,
            feeStructureId: feeStructure.id,
            title: feeStructure.title,
            totalAmount: feeStructure.amount,
            paidAmount: 0,
            dueDate: feeStructure.dueDate,
            status: 'PENDING',
            payments: [],
          });
          assignedCount++;
        });
    }
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_FEE_STRUCTURE', 'FeeStructure', feeStructure.id, `${feeStructure.title} assigned to ${assignedCount} students`);
    await saveDatabase(db);
    res.status(201).json({ feeStructure, assignedCount });
  });

  app.post('/api/fees/:studentFeeId/pay', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      amount: z.coerce.number().positive(),
      method: z.enum(['Bank Transfer', 'Campus Cash Desk', 'Cheque / DD', 'Institutional Portal Ledger']),
      referenceNo: z.string().trim().max(80).optional(),
      notes: z.string().trim().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid payment payload' });
    const db = await loadDatabase();
    const fee = db.studentFees.find((f) => f.id === req.params.studentFeeId);
    if (!fee) return res.status(404).json({ error: 'Fee invoice not found' });

    const remaining = Math.max(0, fee.totalAmount - fee.paidAmount);
    if (parsed.data.amount > remaining + 0.01) {
      return res.status(400).json({ error: `Payment exceeds remaining balance ($${remaining.toFixed(2)})` });
    }

    const receiptNumber = `RCP-2026-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const payment = {
      id: generateId('pay'),
      receiptNumber,
      studentFeeId: fee.id,
      amount: parsed.data.amount,
      method: parsed.data.method,
      referenceNo: parsed.data.referenceNo || `REF-${Date.now().toString().slice(-6)}`,
      paidAt: new Date().toISOString(),
      notes: parsed.data.notes,
    };
    fee.payments.push(payment);
    fee.paidAmount = Number((fee.paidAmount + parsed.data.amount).toFixed(2));
    fee.status = fee.paidAmount >= fee.totalAmount ? 'PAID' : 'PARTIALLY_PAID';

    const stu = db.students.find((s) => s.id === fee.studentId);
    if (stu) {
      db.notifications.unshift({
        id: generateId('notif'),
        userId: stu.userId,
        title: `Fee Payment Recorded (${receiptNumber})`,
        message: `$${parsed.data.amount.toFixed(2)} received towards ${fee.title}.`,
        type: 'SUCCESS',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }

    addAudit(db, req.authUser!.email, req.authUser!.id, 'RECORD_PAYMENT', 'StudentFee', fee.id, `Recorded $${parsed.data.amount} (${receiptNumber})`);
    await saveDatabase(db);
    res.json({ studentFee: fee, payment });
  });

  app.post('/api/fees/:studentFeeId/remind', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const fee = db.studentFees.find((f) => f.id === req.params.studentFeeId);
    if (!fee) return res.status(404).json({ error: 'Fee record not found' });
    const stu = db.students.find((s) => s.id === fee.studentId);
    if (stu) {
      const due = Math.max(0, fee.totalAmount - fee.paidAmount);
      db.notifications.unshift({
        id: generateId('notif'),
        userId: stu.userId,
        title: 'Fee Payment Reminder',
        message: `Reminder: $${due.toFixed(2)} pending for ${fee.title} (due ${fee.dueDate}).`,
        type: 'WARNING',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      await saveDatabase(db);
    }
    res.json({ message: 'Fee reminder notification sent to student' });
  });

  // --------------------------------------------------------------------------
  // TIMETABLE MANAGEMENT (WITH TEACHER & CLASSROOM CONFLICT PREVENTION)
  // --------------------------------------------------------------------------
  app.get('/api/timetable', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    let slots = [...db.timetables];
    if (req.authUser!.role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      slots = stu ? slots.filter((t) => t.classId === stu.classId) : [];
    }
    res.json({
      slots,
      classes: db.classes,
      subjects: db.subjects,
      teachers: db.teachers,
    });
  });

  app.post('/api/timetable', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      dayOfWeek: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      room: z.string().trim().min(1).max(60),
      classId: z.string().min(1),
      subjectId: z.string().min(1),
      teacherId: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid timetable slot' });

    if (timeToMinutes(parsed.data.startTime) >= timeToMinutes(parsed.data.endTime)) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const db = await loadDatabase();
    const sameDay = db.timetables.filter((t) => t.dayOfWeek === parsed.data.dayOfWeek);

    for (const existing of sameDay) {
      if (timesOverlap(parsed.data.startTime, parsed.data.endTime, existing.startTime, existing.endTime)) {
        if (existing.teacherId === parsed.data.teacherId) {
          return res.status(409).json({
            error: `Teacher conflict: Instructor is already scheduled ${existing.startTime}-${existing.endTime} in ${existing.room}.`,
          });
        }
        if (existing.room.toLowerCase() === parsed.data.room.toLowerCase()) {
          return res.status(409).json({
            error: `Classroom conflict: ${existing.room} is already booked ${existing.startTime}-${existing.endTime}.`,
          });
        }
        if (existing.classId === parsed.data.classId) {
          return res.status(409).json({
            error: `Class conflict: This class already has a session scheduled ${existing.startTime}-${existing.endTime}.`,
          });
        }
      }
    }

    const slot = { id: generateId('tt'), ...parsed.data };
    db.timetables.push(slot);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_TIMETABLE', 'Timetable', slot.id, `${slot.dayOfWeek} ${slot.startTime}-${slot.endTime} (${slot.room})`);
    await saveDatabase(db);
    res.status(201).json({ slot });
  });

  app.delete('/api/timetable/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.timetables = db.timetables.filter((t) => t.id !== req.params.id);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // ASSIGNMENTS & SUBMISSIONS
  // --------------------------------------------------------------------------
  app.get('/api/assignments', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const role = req.authUser!.role;
    let assignments = [...db.assignments];
    let submissions = [...db.submissions];

    if (role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      if (!stu) return res.json({ assignments: [], submissions: [], classes: [], subjects: [], students: [] });
      assignments = assignments.filter((a) => a.classId === stu.classId);
      submissions = submissions.filter((s) => s.studentId === stu.id);
    } else if (role === 'TEACHER') {
      const tch = getTeacherForUser(db, req.authUser!.id);
      const assigned = tch ? getTeacherAssignedClassIds(db, tch.id) : new Set<string>();
      assignments = assignments.filter((a) => a.teacherId === tch?.id || assigned.has(a.classId));
      const asgIds = new Set(assignments.map((a) => a.id));
      submissions = submissions.filter((s) => asgIds.has(s.assignmentId));
    }

    res.json({
      assignments,
      submissions,
      classes: db.classes,
      subjects: db.subjects,
      teachers: db.teachers,
      students: role === 'STUDENT' ? [] : db.students,
    });
  });

  app.post('/api/assignments', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(150),
      description: z.string().trim().min(5).max(2000),
      dueDate: z.string().min(4),
      maxScore: z.coerce.number().int().min(1).max(1000),
      classId: z.string().min(1),
      subjectId: z.string().min(1),
      attachmentName: z.string().trim().max(150).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment' });

    const db = await loadDatabase();
    const tch = getTeacherForUser(db, req.authUser!.id);
    const teacherId = tch?.id || db.subjects.find((s) => s.id === parsed.data.subjectId)?.teacherId || db.teachers[0]?.id || 'tch_1';

    const assignment = {
      id: generateId('asg'),
      ...parsed.data,
      teacherId,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.assignments.unshift(assignment);

    db.students
      .filter((s) => s.classId === assignment.classId)
      .forEach((stu) => {
        db.notifications.unshift({
          id: generateId('notif'),
          userId: stu.userId,
          title: `New Assignment: ${assignment.title}`,
          message: `Due on ${assignment.dueDate} · Max Score: ${assignment.maxScore}`,
          type: 'INFO',
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      });

    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_ASSIGNMENT', 'Assignment', assignment.id, assignment.title);
    await saveDatabase(db);
    res.status(201).json({ assignment });
  });

  app.post('/api/assignments/:id/submit', requireAuth, requireRole('STUDENT'), async (req: AuthRequest, res) => {
    const schema = z.object({
      content: z.string().trim().min(3).max(4000),
      fileName: z.string().trim().max(150).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Submission notes are required' });

    const db = await loadDatabase();
    const stu = getStudentForUser(db, req.authUser!.id);
    if (!stu) return res.status(404).json({ error: 'Student profile not found' });
    const assignment = db.assignments.find((a) => a.id === req.params.id);
    if (!assignment || assignment.classId !== stu.classId) {
      return res.status(404).json({ error: 'Assignment not found for your class' });
    }

    const existing = db.submissions.find((s) => s.assignmentId === assignment.id && s.studentId === stu.id);
    const isLate = new Date().toISOString().slice(0, 10) > assignment.dueDate;
    if (existing) {
      existing.content = parsed.data.content;
      existing.fileName = parsed.data.fileName;
      existing.status = isLate ? 'LATE' : 'SUBMITTED';
      existing.submittedAt = new Date().toISOString().slice(0, 10);
      await saveDatabase(db);
      return res.json({ submission: existing });
    }

    const submission = {
      id: generateId('subm'),
      assignmentId: assignment.id,
      studentId: stu.id,
      content: parsed.data.content,
      fileName: parsed.data.fileName,
      status: (isLate ? 'LATE' : 'SUBMITTED') as 'LATE' | 'SUBMITTED',
      submittedAt: new Date().toISOString().slice(0, 10),
    };
    db.submissions.push(submission);
    await saveDatabase(db);
    res.status(201).json({ submission });
  });

  app.patch('/api/assignments/submissions/:submissionId/grade', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      score: z.coerce.number().min(0),
      feedback: z.string().trim().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid score required' });
    const db = await loadDatabase();
    const sub = db.submissions.find((s) => s.id === req.params.submissionId);
    if (!sub) return res.status(404).json({ error: 'Submission not found' });
    const asg = db.assignments.find((a) => a.id === sub.assignmentId);
    if (asg && parsed.data.score > asg.maxScore) {
      return res.status(400).json({ error: `Score cannot exceed max score (${asg.maxScore})` });
    }
    sub.score = parsed.data.score;
    sub.feedback = parsed.data.feedback;
    sub.status = 'GRADED';

    const stu = db.students.find((s) => s.id === sub.studentId);
    if (stu && asg) {
      db.notifications.unshift({
        id: generateId('notif'),
        userId: stu.userId,
        title: `Assignment Graded: ${asg.title}`,
        message: `Scored ${sub.score}/${asg.maxScore}`,
        type: 'SUCCESS',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }
    await saveDatabase(db);
    res.json({ submission: sub });
  });

  // --------------------------------------------------------------------------
  // ANNOUNCEMENTS & NOTIFICATIONS
  // --------------------------------------------------------------------------
  app.get('/api/announcements', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    let list = [...db.announcements];
    if (req.authUser!.role === 'STUDENT') {
      const stu = getStudentForUser(db, req.authUser!.id);
      list = list.filter(
        (a) => a.targetRole === 'ALL' || a.targetRole === 'STUDENT' || (a.targetRole === 'CLASS' && a.targetClassId === stu?.classId)
      );
    } else if (req.authUser!.role === 'TEACHER') {
      list = list.filter((a) => a.targetRole === 'ALL' || a.targetRole === 'TEACHER');
    }
    res.json({ announcements: list, classes: db.classes });
  });

  app.post('/api/announcements', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(150),
      content: z.string().trim().min(5).max(2000),
      targetRole: z.enum(['ALL', 'TEACHER', 'STUDENT', 'CLASS']),
      targetClassId: z.string().optional(),
      priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']).default('NORMAL'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid announcement' });

    const db = await loadDatabase();
    const announcement = {
      id: generateId('ann'),
      ...parsed.data,
      authorId: req.authUser!.id,
      authorName: req.authUser!.fullName,
      publishedAt: new Date().toISOString(),
    };
    db.announcements.unshift(announcement);

    // Fan-out in-app notifications
    db.users.forEach((u) => {
      if (u.id === req.authUser!.id) return;
      const matchesAll = announcement.targetRole === 'ALL';
      const matchesRole = announcement.targetRole === u.roleName;
      const matchesClass =
        announcement.targetRole === 'CLASS' &&
        db.students.some((s) => s.userId === u.id && s.classId === announcement.targetClassId);

      if (matchesAll || matchesRole || matchesClass) {
        db.notifications.unshift({
          id: generateId('notif'),
          userId: u.id,
          title: announcement.title,
          message: announcement.content.slice(0, 120),
          type: announcement.priority === 'URGENT' ? 'ALERT' : announcement.priority === 'IMPORTANT' ? 'WARNING' : 'INFO',
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    });

    addAudit(db, req.authUser!.email, req.authUser!.id, 'CREATE_ANNOUNCEMENT', 'Announcement', announcement.id, announcement.title);
    await saveDatabase(db);
    res.status(201).json({ announcement });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.announcements = db.announcements.filter((a) => a.id !== req.params.id);
    await saveDatabase(db);
    res.json({ ok: true });
  });

  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const notifications = db.notifications.filter((n) => n.userId === req.authUser!.id);
    res.json({ notifications });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    const n = db.notifications.find((item) => item.id === req.params.id && item.userId === req.authUser!.id);
    if (n) n.isRead = true;
    await saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    const db = await loadDatabase();
    db.notifications.forEach((n) => {
      if (n.userId === req.authUser!.id) n.isRead = true;
    });
    await saveDatabase(db);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // USER MANAGEMENT, SETTINGS, AUDIT LOGS & REPORTS
  // --------------------------------------------------------------------------
  app.get('/api/users', requireAuth, requireRole('ADMIN'), async (_req, res) => {
    const db = await loadDatabase();
    res.json({ users: db.users.map(stripSensitiveUser), auditLogs: db.auditLogs.slice(0, 50) });
  });

  app.patch('/api/users/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      isActive: z.boolean().optional(),
      roleName: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user update' });
    const db = await loadDatabase();
    const usr = db.users.find((u) => u.id === req.params.id);
    if (!usr) return res.status(404).json({ error: 'User not found' });
    if (usr.id === req.authUser!.id && parsed.data.isActive === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own admin account' });
    }
    if (parsed.data.isActive !== undefined) usr.isActive = parsed.data.isActive;
    if (parsed.data.roleName) {
      usr.roleName = parsed.data.roleName;
      usr.roleId = db.roles.find((r) => r.name === parsed.data.roleName)?.id || usr.roleId;
    }
    addAudit(db, req.authUser!.email, req.authUser!.id, 'UPDATE_USER', 'User', usr.id, `Updated user ${usr.email}`);
    await saveDatabase(db);
    res.json({ user: stripSensitiveUser(usr) });
  });

  app.get('/api/settings', requireAuth, requireRole('ADMIN'), async (_req, res) => {
    const db = await loadDatabase();
    res.json({ settings: db.settings, storageMode: getStorageMode() });
  });

  app.patch('/api/settings', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
    const schema = z.object({
      institutionName: z.string().trim().min(2).max(150).optional(),
      institutionCode: z.string().trim().min(2).max(30).optional(),
      address: z.string().trim().max(250).optional(),
      contactEmail: z.string().trim().email().optional(),
      allowSelfRegistration: z.boolean().optional(),
      gradingScale: z
        .array(
          z.object({
            grade: z.string().min(1).max(5),
            minPercentage: z.number().min(0).max(100),
            maxPercentage: z.number().min(0).max(100),
            gpa: z.number().min(0).max(5),
            label: z.string().min(1).max(40),
          })
        )
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid settings payload' });
    const db = await loadDatabase();
    Object.assign(db.settings, parsed.data);
    addAudit(db, req.authUser!.email, req.authUser!.id, 'UPDATE_SETTINGS', 'Settings', 'institution', 'Updated institutional settings & grading scale');
    await saveDatabase(db);
    res.json({ settings: db.settings });
  });

  app.get('/api/reports', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = await loadDatabase();
    const classId = String(req.query.classId || '');
    const departmentId = String(req.query.departmentId || '');
    const startDate = String(req.query.startDate || '');
    const endDate = String(req.query.endDate || '');

    const filteredStudents = db.students.filter(
      (s) => (!classId || s.classId === classId) && (!departmentId || s.departmentId === departmentId)
    );
    const stuIds = new Set(filteredStudents.map((s) => s.id));

    const filteredAttendance = db.attendance.filter(
      (a) =>
        stuIds.has(a.studentId) &&
        (!startDate || a.date >= startDate) &&
        (!endDate || a.date <= endDate)
    );
    const filteredFees = db.studentFees.filter((f) => stuIds.has(f.studentId));
    const filteredResults = db.examResults.filter((r) => stuIds.has(r.studentId));

    res.json({
      students: filteredStudents,
      teachers: db.teachers.filter((t) => !departmentId || t.departmentId === departmentId),
      attendance: filteredAttendance,
      fees: filteredFees,
      results: filteredResults,
      departments: db.departments,
      classes: db.classes,
      courses: db.courses,
      subjects: db.subjects,
      examinations: db.examinations,
    });
  });

  // Guarantee /api/* never falls through to Vite HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Global Express JSON error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // --------------------------------------------------------------------------
  // VITE / STATIC SERVING
  // --------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduManage full-stack server running on http://0.0.0.0:${PORT} (storage: ${getStorageMode()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduManage server:', err);
  process.exit(1);
});
