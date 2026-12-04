import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type {
  AcademicYear,
  Announcement,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  AuditLogEntry,
  ClassRoom,
  ContactInquiry,
  Course,
  Department,
  Examination,
  ExamResult,
  FeeStructure,
  GradingRule,
  InstitutionSettings,
  NotificationItem,
  RoleRecord,
  SafeUser,
  Student,
  StudentFee,
  Subject,
  Teacher,
  TimetableSlot,
  UserRole,
} from '../src/types/edumanage.ts';

export interface StoredUser extends SafeUser {
  passwordHash: string;
  roleId: string;
  resetToken?: string;
  resetTokenExpiry?: string;
}

export interface EduManageDatabase {
  roles: RoleRecord[];
  users: StoredUser[];
  academicYears: AcademicYear[];
  departments: Department[];
  courses: Course[];
  classes: ClassRoom[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  attendance: AttendanceRecord[];
  examinations: Examination[];
  examResults: ExamResult[];
  feeStructures: FeeStructure[];
  studentFees: StudentFee[];
  timetables: TimetableSlot[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  settings: InstitutionSettings;
  contactInquiries: ContactInquiry[];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function stripSensitiveUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    roleName: user.roleName,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export function computeGrade(percentage: number, scale: GradingRule[]): { grade: string; passed: boolean } {
  const sorted = [...scale].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const rule of sorted) {
    if (percentage >= rule.minPercentage) {
      return {
        grade: rule.grade,
        passed: rule.grade !== 'F' && percentage >= 40,
      };
    }
  }
  return { grade: 'F', passed: false };
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function buildInitialSeedState(hasher: (p: string) => string = hashPassword): EduManageDatabase {
  const adminHash = hasher('Admin@1234');
  const teacherHash = hasher('Teacher@1234');
  const studentHash = hasher('Student@1234');

  const roles: RoleRecord[] = [
    {
      id: 'role_admin',
      name: 'ADMIN',
      description: 'Full institutional administration privileges',
      permissions: ['*'],
    },
    {
      id: 'role_teacher',
      name: 'TEACHER',
      description: 'Assigned classes, attendance, examinations, grading, and assignments',
      permissions: ['classes:read', 'students:read', 'attendance:write', 'exams:write', 'assignments:write'],
    },
    {
      id: 'role_student',
      name: 'STUDENT',
      description: 'Personal profile, attendance, published results, fees, and assignments',
      permissions: ['self:read', 'assignments:submit', 'announcements:read'],
    },
  ];

  const academicYears: AcademicYear[] = [
    { id: 'ay_2024', name: '2024-2025', startDate: '2024-08-01', endDate: '2025-05-30', isCurrent: false },
    { id: 'ay_2025', name: '2025-2026', startDate: '2025-08-01', endDate: '2026-05-30', isCurrent: false },
    { id: 'ay_2026', name: '2026-2027', startDate: '2026-08-01', endDate: '2027-05-30', isCurrent: true },
  ];

  const departments: Department[] = [
    {
      id: 'dept_cs',
      code: 'CSE',
      name: 'Computer Science & Engineering',
      headName: 'Dr. Sarah Jenkins',
      description: 'Software engineering, algorithms, distributed systems, and cloud architecture.',
    },
    {
      id: 'dept_ds',
      code: 'DSAI',
      name: 'Data Science & AI',
      headName: 'Prof. Vikram Deshmukh',
      description: 'Applied machine learning, statistical modeling, and neural computing.',
    },
    {
      id: 'dept_ec',
      code: 'ECE',
      name: 'Electronics & Communication',
      headName: 'Dr. Elena Rostova',
      description: 'Embedded hardware, VLSI systems, and signal processing.',
    },
    {
      id: 'dept_ba',
      code: 'BBA',
      name: 'Business Administration',
      headName: 'Prof. Marcus Vance',
      description: 'Strategic management, corporate finance, and entrepreneurship.',
    },
  ];

  const courses: Course[] = [
    { id: 'course_btech_cs', code: 'BTECH-CS', name: 'B.Tech Computer Science', credits: 160, duration: '4 Years', departmentId: 'dept_cs' },
    { id: 'course_msc_ds', code: 'MSC-DS', name: 'M.Sc Data Science & AI', credits: 80, duration: '2 Years', departmentId: 'dept_ds' },
    { id: 'course_btech_ec', code: 'BTECH-EC', name: 'B.Tech Electronics & Comm.', credits: 160, duration: '4 Years', departmentId: 'dept_ec' },
    { id: 'course_bba', code: 'BBA-GEN', name: 'Bachelor of Business Admin', credits: 120, duration: '3 Years', departmentId: 'dept_ba' },
  ];

  const users: StoredUser[] = [
    {
      id: 'usr_admin_1',
      email: 'admin@edumanage.edu',
      passwordHash: adminHash,
      fullName: 'Dr. Aravind Kulkarni',
      roleName: 'ADMIN',
      roleId: 'role_admin',
      phone: '+1 (555) 201-4400',
      isActive: true,
      createdAt: '2026-01-10T09:00:00.000Z',
    },
    {
      id: 'usr_tch_1',
      email: 'teacher@edumanage.edu',
      passwordHash: teacherHash,
      fullName: 'Dr. Sarah Jenkins',
      roleName: 'TEACHER',
      roleId: 'role_teacher',
      phone: '+1 (555) 201-4411',
      isActive: true,
      createdAt: '2026-01-12T09:00:00.000Z',
    },
    {
      id: 'usr_tch_2',
      email: 'vikram.deshmukh@edumanage.edu',
      passwordHash: teacherHash,
      fullName: 'Prof. Vikram Deshmukh',
      roleName: 'TEACHER',
      roleId: 'role_teacher',
      phone: '+1 (555) 201-4412',
      isActive: true,
      createdAt: '2026-01-14T09:00:00.000Z',
    },
    {
      id: 'usr_tch_3',
      email: 'elena.rostova@edumanage.edu',
      passwordHash: teacherHash,
      fullName: 'Dr. Elena Rostova',
      roleName: 'TEACHER',
      roleId: 'role_teacher',
      phone: '+1 (555) 201-4413',
      isActive: true,
      createdAt: '2026-01-15T09:00:00.000Z',
    },
    {
      id: 'usr_tch_4',
      email: 'marcus.vance@edumanage.edu',
      passwordHash: teacherHash,
      fullName: 'Prof. Marcus Vance',
      roleName: 'TEACHER',
      roleId: 'role_teacher',
      phone: '+1 (555) 201-4414',
      isActive: true,
      createdAt: '2026-01-16T09:00:00.000Z',
    },
  ];

  const teachers: Teacher[] = [
    {
      id: 'tch_1',
      teacherCode: 'FAC-1001',
      userId: 'usr_tch_1',
      fullName: 'Dr. Sarah Jenkins',
      email: 'teacher@edumanage.edu',
      contactNumber: '+1 (555) 201-4411',
      qualification: 'Ph.D. Computer Science (MIT)',
      joiningDate: '2022-07-15',
      employmentStatus: 'ACTIVE',
      departmentId: 'dept_cs',
    },
    {
      id: 'tch_2',
      teacherCode: 'FAC-1002',
      userId: 'usr_tch_2',
      fullName: 'Prof. Vikram Deshmukh',
      email: 'vikram.deshmukh@edumanage.edu',
      contactNumber: '+1 (555) 201-4412',
      qualification: 'M.Tech AI & Data Science (IIT Bombay)',
      joiningDate: '2023-01-10',
      employmentStatus: 'ACTIVE',
      departmentId: 'dept_ds',
    },
    {
      id: 'tch_3',
      teacherCode: 'FAC-1003',
      userId: 'usr_tch_3',
      fullName: 'Dr. Elena Rostova',
      email: 'elena.rostova@edumanage.edu',
      contactNumber: '+1 (555) 201-4413',
      qualification: 'Ph.D. VLSI & Embedded Systems',
      joiningDate: '2021-08-20',
      employmentStatus: 'ACTIVE',
      departmentId: 'dept_ec',
    },
    {
      id: 'tch_4',
      teacherCode: 'FAC-1004',
      userId: 'usr_tch_4',
      fullName: 'Prof. Marcus Vance',
      email: 'marcus.vance@edumanage.edu',
      contactNumber: '+1 (555) 201-4414',
      qualification: 'MBA Finance & Strategy (Wharton)',
      joiningDate: '2024-02-01',
      employmentStatus: 'ACTIVE',
      departmentId: 'dept_ba',
    },
  ];

  const classes: ClassRoom[] = [
    {
      id: 'cls_cse_3a',
      name: 'CSE-3',
      section: 'A',
      semester: 5,
      roomNumber: 'Tech Block 301',
      capacity: 45,
      departmentId: 'dept_cs',
      courseId: 'course_btech_cs',
      academicYearId: 'ay_2026',
      classTeacherId: 'tch_1',
    },
    {
      id: 'cls_ds_1a',
      name: 'DS-1',
      section: 'A',
      semester: 1,
      roomNumber: 'AI Lab 104',
      capacity: 35,
      departmentId: 'dept_ds',
      courseId: 'course_msc_ds',
      academicYearId: 'ay_2026',
      classTeacherId: 'tch_2',
    },
    {
      id: 'cls_ece_2a',
      name: 'ECE-2',
      section: 'A',
      semester: 3,
      roomNumber: 'Hardware Wing 202',
      capacity: 40,
      departmentId: 'dept_ec',
      courseId: 'course_btech_ec',
      academicYearId: 'ay_2026',
      classTeacherId: 'tch_3',
    },
    {
      id: 'cls_bba_1a',
      name: 'BBA-1',
      section: 'A',
      semester: 1,
      roomNumber: 'Commerce Hall 108',
      capacity: 50,
      departmentId: 'dept_ba',
      courseId: 'course_bba',
      academicYearId: 'ay_2026',
      classTeacherId: 'tch_4',
    },
  ];

  const subjects: Subject[] = [
    { id: 'sub_cs301', code: 'CS301', name: 'Design & Analysis of Algorithms', credits: 4, courseId: 'course_btech_cs', teacherId: 'tch_1' },
    { id: 'sub_cs302', code: 'CS302', name: 'Database Management Systems', credits: 4, courseId: 'course_btech_cs', teacherId: 'tch_1' },
    { id: 'sub_cs303', code: 'CS303', name: 'Full-Stack Web Architecture', credits: 4, courseId: 'course_btech_cs', teacherId: 'tch_2' },
    { id: 'sub_ds401', code: 'DS401', name: 'Applied Machine Learning', credits: 4, courseId: 'course_msc_ds', teacherId: 'tch_2' },
    { id: 'sub_ec201', code: 'EC201', name: 'Digital Signal Processing', credits: 4, courseId: 'course_btech_ec', teacherId: 'tch_3' },
    { id: 'sub_ba101', code: 'BA101', name: 'Corporate Financial Accounting', credits: 3, courseId: 'course_bba', teacherId: 'tch_4' },
  ];

  const studentProfiles: Array<{
    id: string;
    code: string;
    name: string;
    email: string;
    gender: 'MALE' | 'FEMALE' | 'OTHER';
    dept: string;
    course: string;
    cls: string;
    roll: string;
    guardian: string;
  }> = [
    { id: 'stu_1', code: 'EDU-2026-001', name: 'Aarav Patel', email: 'student@edumanage.edu', gender: 'MALE', dept: 'dept_cs', course: 'course_btech_cs', cls: 'cls_cse_3a', roll: 'CSE3A-01', guardian: 'Rajesh Patel' },
    { id: 'stu_2', code: 'EDU-2026-002', name: 'Ananya Sharma', email: 'ananya.sharma@edumanage.edu', gender: 'FEMALE', dept: 'dept_cs', course: 'course_btech_cs', cls: 'cls_cse_3a', roll: 'CSE3A-02', guardian: 'Meera Sharma' },
    { id: 'stu_3', code: 'EDU-2026-003', name: 'Liam OConnor', email: 'liam.oconnor@edumanage.edu', gender: 'MALE', dept: 'dept_cs', course: 'course_btech_cs', cls: 'cls_cse_3a', roll: 'CSE3A-03', guardian: 'Patrick OConnor' },
    { id: 'stu_4', code: 'EDU-2026-004', name: 'Sophia Chen', email: 'sophia.chen@edumanage.edu', gender: 'FEMALE', dept: 'dept_cs', course: 'course_btech_cs', cls: 'cls_cse_3a', roll: 'CSE3A-04', guardian: 'Wei Chen' },
    { id: 'stu_5', code: 'EDU-2026-005', name: 'Rohan Deshpande', email: 'rohan.d@edumanage.edu', gender: 'MALE', dept: 'dept_cs', course: 'course_btech_cs', cls: 'cls_cse_3a', roll: 'CSE3A-05', guardian: 'Suresh Deshpande' },
    { id: 'stu_6', code: 'EDU-2026-006', name: 'Priya Nair', email: 'priya.nair@edumanage.edu', gender: 'FEMALE', dept: 'dept_ds', course: 'course_msc_ds', cls: 'cls_ds_1a', roll: 'DS1A-01', guardian: 'Arjun Nair' },
    { id: 'stu_7', code: 'EDU-2026-007', name: 'Ethan Brooks', email: 'ethan.brooks@edumanage.edu', gender: 'MALE', dept: 'dept_ds', course: 'course_msc_ds', cls: 'cls_ds_1a', roll: 'DS1A-02', guardian: 'Claire Brooks' },
    { id: 'stu_8', code: 'EDU-2026-008', name: 'Zoya Khan', email: 'zoya.khan@edumanage.edu', gender: 'FEMALE', dept: 'dept_ec', course: 'course_btech_ec', cls: 'cls_ece_2a', roll: 'ECE2A-01', guardian: 'Imran Khan' },
    { id: 'stu_9', code: 'EDU-2026-009', name: 'Daniel Kim', email: 'daniel.kim@edumanage.edu', gender: 'MALE', dept: 'dept_ec', course: 'course_btech_ec', cls: 'cls_ece_2a', roll: 'ECE2A-02', guardian: 'Ji-hoon Kim' },
    { id: 'stu_10', code: 'EDU-2026-010', name: 'Ishita Verma', email: 'ishita.verma@edumanage.edu', gender: 'FEMALE', dept: 'dept_ba', course: 'course_bba', cls: 'cls_bba_1a', roll: 'BBA1A-01', guardian: 'Alok Verma' },
  ];

  const students: Student[] = studentProfiles.map((sp, idx) => {
    const uid = `usr_${sp.id}`;
    users.push({
      id: uid,
      email: sp.email,
      passwordHash: studentHash,
      fullName: sp.name,
      roleName: 'STUDENT',
      roleId: 'role_student',
      phone: `+1 (555) 310-010${idx}`,
      isActive: true,
      createdAt: `2026-08-0${(idx % 8) + 1}T10:00:00.000Z`,
    });
    return {
      id: sp.id,
      studentCode: sp.code,
      userId: uid,
      fullName: sp.name,
      email: sp.email,
      phone: `+1 (555) 310-010${idx}`,
      dateOfBirth: `200${4 + (idx % 3)}-0${(idx % 8) + 1}-15`,
      gender: sp.gender,
      address: `${120 + idx * 14} University Avenue, Campus North`,
      admissionDate: '2026-08-01',
      rollNumber: sp.roll,
      guardianName: sp.guardian,
      guardianContact: `+1 (555) 490-020${idx}`,
      status: 'ACTIVE',
      departmentId: sp.dept,
      courseId: sp.course,
      classId: sp.cls,
      academicYearId: 'ay_2026',
    };
  });

  // Generate 7 recent days of realistic attendance records
  const attendance: AttendanceRecord[] = [];
  for (let d = 6; d >= 0; d--) {
    const dateStr = isoDateOffset(-d);
    students.forEach((stu, idx) => {
      const mod = (idx + d) % 11;
      const status = mod === 0 ? 'ABSENT' : mod === 5 ? 'LATE' : mod === 9 ? 'EXCUSED' : 'PRESENT';
      attendance.push({
        id: `att_${dateStr}_${stu.id}`,
        date: dateStr,
        status,
        remarks: status === 'ABSENT' ? 'Parent notified' : status === 'LATE' ? 'Arrived 10m late' : undefined,
        studentId: stu.id,
        classId: stu.classId,
        teacherId: stu.classId === 'cls_cse_3a' ? 'tch_1' : stu.classId === 'cls_ds_1a' ? 'tch_2' : stu.classId === 'cls_ece_2a' ? 'tch_3' : 'tch_4',
        createdAt: `${dateStr}T09:15:00.000Z`,
      });
    });
  }

  const examinations: Examination[] = [
    {
      id: 'exam_mid_fall',
      title: 'Mid-Term Assessment — Fall 2026',
      examType: 'Mid-Term',
      startDate: isoDateOffset(-14),
      endDate: isoDateOffset(-10),
      status: 'PUBLISHED',
      classId: 'cls_cse_3a',
      academicYearId: 'ay_2026',
      subjects: [
        { id: 'exsub_1', examinationId: 'exam_mid_fall', subjectId: 'sub_cs301', examDate: isoDateOffset(-14), maxMarks: 100, passMarks: 40 },
        { id: 'exsub_2', examinationId: 'exam_mid_fall', subjectId: 'sub_cs302', examDate: isoDateOffset(-12), maxMarks: 100, passMarks: 40 },
        { id: 'exsub_3', examinationId: 'exam_mid_fall', subjectId: 'sub_cs303', examDate: isoDateOffset(-10), maxMarks: 100, passMarks: 40 },
      ],
    },
    {
      id: 'exam_final_fall',
      title: 'End-Semester Theory Examinations',
      examType: 'Final',
      startDate: isoDateOffset(12),
      endDate: isoDateOffset(20),
      status: 'UPCOMING',
      classId: 'cls_cse_3a',
      academicYearId: 'ay_2026',
      subjects: [
        { id: 'exsub_4', examinationId: 'exam_final_fall', subjectId: 'sub_cs301', examDate: isoDateOffset(12), maxMarks: 100, passMarks: 40 },
        { id: 'exsub_5', examinationId: 'exam_final_fall', subjectId: 'sub_cs302', examDate: isoDateOffset(15), maxMarks: 100, passMarks: 40 },
      ],
    },
    {
      id: 'exam_ds_unit',
      title: 'Machine Learning Practical Evaluation',
      examType: 'Practical',
      startDate: isoDateOffset(5),
      endDate: isoDateOffset(6),
      status: 'UPCOMING',
      classId: 'cls_ds_1a',
      academicYearId: 'ay_2026',
      subjects: [
        { id: 'exsub_6', examinationId: 'exam_ds_unit', subjectId: 'sub_ds401', examDate: isoDateOffset(5), maxMarks: 100, passMarks: 45 },
      ],
    },
  ];

  const gradingScale: GradingRule[] = [
    { grade: 'A+', minPercentage: 90, maxPercentage: 100, gpa: 4.0, label: 'Outstanding' },
    { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gpa: 3.7, label: 'Excellent' },
    { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gpa: 3.3, label: 'Very Good' },
    { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gpa: 3.0, label: 'Good' },
    { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gpa: 2.3, label: 'Satisfactory' },
    { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gpa: 1.7, label: 'Pass' },
    { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gpa: 0.0, label: 'Fail' },
  ];

  const cseStudents = students.filter((s) => s.classId === 'cls_cse_3a');
  const examResults: ExamResult[] = [];
  const sampleScores = [
    [92, 88, 95],
    [85, 91, 87],
    [76, 72, 81],
    [94, 96, 90],
    [64, 58, 69],
  ];
  cseStudents.forEach((stu, sIdx) => {
    examinations[0].subjects.forEach((exSub, subIdx) => {
      const marks = sampleScores[sIdx]?.[subIdx] ?? 78;
      const pct = Number(((marks / exSub.maxMarks) * 100).toFixed(2));
      const { grade, passed } = computeGrade(pct, gradingScale);
      examResults.push({
        id: `res_${exSub.id}_${stu.id}`,
        examinationId: 'exam_mid_fall',
        examSubjectId: exSub.id,
        subjectId: exSub.subjectId,
        studentId: stu.id,
        marksObtained: marks,
        maxMarks: exSub.maxMarks,
        percentage: pct,
        grade,
        passed,
        published: true,
        remarks: passed ? 'Good analytical performance' : 'Requires remedial review',
      });
    });
  });

  const feeStructures: FeeStructure[] = [
    { id: 'fee_cs_sem5', title: 'B.Tech CSE Tuition — Semester 5', amount: 4500, dueDate: isoDateOffset(15), frequency: 'Semester', courseId: 'course_btech_cs', academicYearId: 'ay_2026' },
    { id: 'fee_ds_sem1', title: 'M.Sc Data Science Tuition — Term 1', amount: 5200, dueDate: isoDateOffset(10), frequency: 'Semester', courseId: 'course_msc_ds', academicYearId: 'ay_2026' },
    { id: 'fee_ec_sem3', title: 'B.Tech ECE Tuition & Lab Fee', amount: 4200, dueDate: isoDateOffset(-5), frequency: 'Semester', courseId: 'course_btech_ec', academicYearId: 'ay_2026' },
    { id: 'fee_bba_sem1', title: 'BBA Foundation Tuition', amount: 3400, dueDate: isoDateOffset(20), frequency: 'Semester', courseId: 'course_bba', academicYearId: 'ay_2026' },
  ];

  const studentFees: StudentFee[] = students.map((stu, idx) => {
    const struct = feeStructures.find((f) => f.courseId === stu.courseId) || feeStructures[0];
    const isPaid = idx % 3 === 0;
    const isPartial = idx % 3 === 1;
    const isOverdue = !isPaid && !isPartial && struct.dueDate < isoDateOffset(0);
    const paidAmount = isPaid ? struct.amount : isPartial ? Math.round(struct.amount * 0.5) : 0;
    const status = isPaid ? 'PAID' : isPartial ? 'PARTIALLY_PAID' : isOverdue ? 'OVERDUE' : 'PENDING';
    return {
      id: `sfee_${stu.id}`,
      studentId: stu.id,
      feeStructureId: struct.id,
      title: struct.title,
      totalAmount: struct.amount,
      paidAmount,
      dueDate: struct.dueDate,
      status,
      payments:
        paidAmount > 0
          ? [
              {
                id: `pay_${stu.id}_1`,
                receiptNumber: `RCP-2026-0${101 + idx}`,
                studentFeeId: `sfee_${stu.id}`,
                amount: paidAmount,
                method: idx % 2 === 0 ? 'Bank Transfer' : 'Campus Cash Desk',
                referenceNo: `TXN-${88210 + idx}`,
                paidAt: `${isoDateOffset(-(idx + 2))}T11:30:00.000Z`,
                notes: isPaid ? 'Full semester settlement' : 'First installment',
              },
            ]
          : [],
    };
  });

  const timetables: TimetableSlot[] = [
    { id: 'tt_1', dayOfWeek: 'Monday', startTime: '09:00', endTime: '10:00', room: 'Tech Block 301', classId: 'cls_cse_3a', subjectId: 'sub_cs301', teacherId: 'tch_1' },
    { id: 'tt_2', dayOfWeek: 'Monday', startTime: '10:15', endTime: '11:15', room: 'Tech Block 301', classId: 'cls_cse_3a', subjectId: 'sub_cs302', teacherId: 'tch_1' },
    { id: 'tt_3', dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:00', room: 'CS Lab 2', classId: 'cls_cse_3a', subjectId: 'sub_cs303', teacherId: 'tch_2' },
    { id: 'tt_4', dayOfWeek: 'Wednesday', startTime: '11:30', endTime: '12:30', room: 'Tech Block 301', classId: 'cls_cse_3a', subjectId: 'sub_cs301', teacherId: 'tch_1' },
    { id: 'tt_5', dayOfWeek: 'Thursday', startTime: '14:00', endTime: '15:00', room: 'Tech Block 301', classId: 'cls_cse_3a', subjectId: 'sub_cs302', teacherId: 'tch_1' },
    { id: 'tt_6', dayOfWeek: 'Friday', startTime: '10:15', endTime: '11:15', room: 'CS Lab 2', classId: 'cls_cse_3a', subjectId: 'sub_cs303', teacherId: 'tch_2' },
    { id: 'tt_7', dayOfWeek: 'Monday', startTime: '11:30', endTime: '12:30', room: 'AI Lab 104', classId: 'cls_ds_1a', subjectId: 'sub_ds401', teacherId: 'tch_2' },
    { id: 'tt_8', dayOfWeek: 'Tuesday', startTime: '10:15', endTime: '11:15', room: 'Hardware Wing 202', classId: 'cls_ece_2a', subjectId: 'sub_ec201', teacherId: 'tch_3' },
    { id: 'tt_9', dayOfWeek: 'Wednesday', startTime: '09:00', endTime: '10:00', room: 'Commerce Hall 108', classId: 'cls_bba_1a', subjectId: 'sub_ba101', teacherId: 'tch_4' },
  ];

  const assignments: Assignment[] = [
    {
      id: 'asg_1',
      title: 'Graph Shortest Path & Dynamic Programming Lab',
      description: 'Implement Dijkstra and Bellman-Ford algorithms with asymptotic time complexity benchmarks on sparse graphs.',
      dueDate: isoDateOffset(4),
      maxScore: 100,
      attachmentName: 'CS301_Assignment_Brief.pdf',
      classId: 'cls_cse_3a',
      subjectId: 'sub_cs301',
      teacherId: 'tch_1',
      createdAt: isoDateOffset(-5),
    },
    {
      id: 'asg_2',
      title: 'PostgreSQL Normalization & Indexing Schema',
      description: 'Design a 3NF relational schema with composite B-Tree indexes and explain query execution plans.',
      dueDate: isoDateOffset(7),
      maxScore: 50,
      attachmentName: 'CS302_Schema_Spec.pdf',
      classId: 'cls_cse_3a',
      subjectId: 'sub_cs302',
      teacherId: 'tch_1',
      createdAt: isoDateOffset(-3),
    },
    {
      id: 'asg_3',
      title: 'Gradient Descent & Feature Scaling Notebook',
      description: 'Compare L1/L2 regularization across cross-validation folds using Python.',
      dueDate: isoDateOffset(6),
      maxScore: 100,
      classId: 'cls_ds_1a',
      subjectId: 'sub_ds401',
      teacherId: 'tch_2',
      createdAt: isoDateOffset(-2),
    },
  ];

  const submissions: AssignmentSubmission[] = [
    {
      id: 'subm_1',
      assignmentId: 'asg_1',
      studentId: 'stu_1',
      content: 'Completed both Dijkstra (min-heap) and Bellman-Ford implementations with benchmark plots attached.',
      fileName: 'aarav_patel_graph_lab.zip',
      score: 94,
      feedback: 'Clean heap implementation and clear complexity analysis.',
      status: 'GRADED',
      submittedAt: isoDateOffset(-1),
    },
    {
      id: 'subm_2',
      assignmentId: 'asg_1',
      studentId: 'stu_2',
      content: 'Submitted full source code and edge-case test suite for negative weight cycles.',
      fileName: 'ananya_sharma_dp_lab.zip',
      status: 'SUBMITTED',
      submittedAt: isoDateOffset(0),
    },
  ];

  const announcements: Announcement[] = [
    {
      id: 'ann_1',
      title: 'Fall 2026 Mid-Term Results Published',
      content: 'Published report cards for CSE-3A Mid-Term Assessments are now live in the Student Portal under My Results.',
      targetRole: 'ALL',
      priority: 'IMPORTANT',
      authorId: 'usr_admin_1',
      authorName: 'Dr. Aravind Kulkarni',
      publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    },
    {
      id: 'ann_2',
      title: 'Semester Fee Payment Window Reminder',
      content: 'Students with pending or partially paid tuition balances are requested to settle dues before the due date to avoid late surcharges.',
      targetRole: 'STUDENT',
      priority: 'URGENT',
      authorId: 'usr_admin_1',
      authorName: 'Dr. Aravind Kulkarni',
      publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      id: 'ann_3',
      title: 'Faculty Grading & Attendance Audit Meeting',
      content: 'Department heads and faculty members will convene Friday at 3:30 PM in Conference Room B for semester syllabus progress review.',
      targetRole: 'TEACHER',
      priority: 'NORMAL',
      authorId: 'usr_admin_1',
      authorName: 'Dr. Aravind Kulkarni',
      publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif_1',
      userId: 'usr_stu_1',
      title: 'Assignment Graded: CS301 Lab',
      message: 'Dr. Sarah Jenkins graded your submission: 94/100.',
      type: 'SUCCESS',
      isRead: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: 'notif_2',
      userId: 'usr_stu_1',
      title: 'Mid-Term Report Card Available',
      message: 'Your Fall 2026 Mid-Term examination results have been published.',
      type: 'INFO',
      isRead: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    },
    {
      id: 'notif_3',
      userId: 'usr_tch_1',
      title: 'New Assignment Submission',
      message: 'Ananya Sharma submitted Graph Shortest Path & Dynamic Programming Lab.',
      type: 'INFO',
      isRead: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    },
    {
      id: 'notif_4',
      userId: 'usr_admin_1',
      title: 'Overdue Fee Alert',
      message: '2 student fee accounts are currently overdue for the 2026-2027 academic term.',
      type: 'WARNING',
      isRead: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud_1',
      userId: 'usr_admin_1',
      actorEmail: 'admin@edumanage.edu',
      action: 'PUBLISH_RESULTS',
      entity: 'Examination',
      entityId: 'exam_mid_fall',
      details: 'Published Fall 2026 Mid-Term results for CSE-3A',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    },
    {
      id: 'aud_2',
      userId: 'usr_tch_1',
      actorEmail: 'teacher@edumanage.edu',
      action: 'MARK_ATTENDANCE',
      entity: 'Attendance',
      entityId: 'cls_cse_3a',
      details: 'Recorded daily attendance for CSE-3A (5 students)',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    },
  ];

  const settings: InstitutionSettings = {
    institutionName: 'EduManage Institute of Technology',
    institutionCode: 'EMIT-2026',
    address: '450 Innovation Campus Drive, Academic District',
    contactEmail: 'registrar@edumanage.edu',
    allowSelfRegistration: true,
    defaultCurrency: 'USD',
    gradingScale,
  };

  return {
    roles,
    users,
    academicYears,
    departments,
    courses,
    classes,
    subjects,
    teachers,
    students,
    attendance,
    examinations,
    examResults,
    feeStructures,
    studentFees,
    timetables,
    assignments,
    submissions,
    announcements,
    notifications,
    auditLogs,
    settings,
    contactInquiries: [],
  };
}

// ============================================================================
// Persistence Driver: Supabase PostgreSQL (pg) -> Supabase Client -> Local Server JSON
// ============================================================================
const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_DB_FILE = path.join(DATA_DIR, 'edumanage-db.json');

let pgPool: Pool | null = null;
let supabaseClient: SupabaseClient | null = null;
let cachedState: EduManageDatabase | null = null;
let pgInitialized = false;
let pgDisabledForSession = false;
let lastConnectionWarning: string | null = null;

export type StorageBackendMode = 'supabase-postgres' | 'supabase-rest' | 'local-server-store';

export function getStorageMode(): StorageBackendMode {
  if (process.env.DATABASE_URL && !pgDisabledForSession) return 'supabase-postgres';
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return 'supabase-rest';
  return 'local-server-store';
}

export function getStorageDiagnostics(): { mode: StorageBackendMode; warning: string | null } {
  return { mode: getStorageMode(), warning: lastConnectionWarning };
}

function getPgPool(): Pool {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 10,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 30000,
    });
    pgPool.on('error', (err) => {
      console.warn('PostgreSQL idle pool notice:', err.message);
    });
  }
  return pgPool;
}

function disablePgPool(reason: string) {
  pgDisabledForSession = true;
  lastConnectionWarning = reason;
  if (pgPool) {
    pgPool.end().catch(() => {});
    pgPool = null;
  }
}

async function canReachDatabaseIpv4(): Promise<boolean> {
  const raw = process.env.DATABASE_URL;
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    await dns.lookup(parsed.hostname, { family: 4 });
    return true;
  } catch {
    disablePgPool(
      'Direct PostgreSQL host has no IPv4 route in this container. Use the Supabase Session/Transaction Pooler URI (IPv4) or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
    );
    return false;
  }
}

function getSupabaseClient(): SupabaseClient {
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
  }
  return supabaseClient;
}

function loadLocalStore(): EduManageDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(LOCAL_DB_FILE)) {
    try {
      const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as EduManageDatabase;
      cachedState = parsed;
      return parsed;
    } catch {
      // Rebuild if corrupted
    }
  }
  const seeded = buildInitialSeedState();
  fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(seeded, null, 2), 'utf8');
  cachedState = seeded;
  return seeded;
}

function saveLocalStore(db: EduManageDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export async function loadDatabase(): Promise<EduManageDatabase> {
  if (cachedState) return cachedState;

  if (process.env.DATABASE_URL && !pgDisabledForSession && (await canReachDatabaseIpv4())) {
    try {
      const pool = getPgPool();
      if (!pgInitialized) {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS edumanage_state (
            id TEXT PRIMARY KEY DEFAULT 'primary',
            payload JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        pgInitialized = true;
      }
      const res = await pool.query<{ payload: EduManageDatabase }>(
        `SELECT payload FROM edumanage_state WHERE id = 'primary' LIMIT 1`
      );
      if (res.rows.length > 0 && res.rows[0].payload) {
        cachedState = res.rows[0].payload;
        return cachedState;
      }
      const seeded = buildInitialSeedState();
      await pool.query(
        `INSERT INTO edumanage_state (id, payload, updated_at) VALUES ('primary', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(seeded)]
      );
      cachedState = seeded;
      return cachedState;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Supabase PostgreSQL unreachable, switching to fallback store:', msg);
      disablePgPool(
        `PostgreSQL unreachable (${msg}). Use the Supabase Session/Transaction Pooler URI (IPv4) or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.`
      );
    }
  }

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const sb = getSupabaseClient();
      const { data, error } = await sb
        .from('edumanage_state')
        .select('payload')
        .eq('id', 'primary')
        .maybeSingle();

      if (!error && data?.payload) {
        cachedState = data.payload as EduManageDatabase;
        return cachedState;
      }
      if (!error) {
        const seeded = buildInitialSeedState();
        const upsertRes = await sb.from('edumanage_state').upsert({
          id: 'primary',
          payload: seeded,
          updated_at: new Date().toISOString(),
        });
        if (!upsertRes.error) {
          cachedState = seeded;
          return cachedState;
        }
        lastConnectionWarning = `Supabase REST table error: ${upsertRes.error.message}`;
      } else {
        lastConnectionWarning = `Supabase REST error: ${error.message}`;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastConnectionWarning = `Supabase REST unreachable (${msg})`;
    }
  }

  return loadLocalStore();
}

export async function saveDatabase(db: EduManageDatabase): Promise<void> {
  cachedState = db;

  if (process.env.DATABASE_URL && !pgDisabledForSession && (await canReachDatabaseIpv4())) {
    try {
      const pool = getPgPool();
      await pool.query(
        `INSERT INTO edumanage_state (id, payload, updated_at) VALUES ('primary', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(db)]
      );
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Supabase PostgreSQL save unreachable, switching to fallback store:', msg);
      disablePgPool(`PostgreSQL save failed (${msg}).`);
    }
  }

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const sb = getSupabaseClient();
      const { error } = await sb.from('edumanage_state').upsert({
        id: 'primary',
        payload: db,
        updated_at: new Date().toISOString(),
      });
      if (!error) return;
      console.warn('Supabase REST save notice, using local store:', error.message);
    } catch (err) {
      console.warn('Supabase REST save exception:', err);
    }
  }

  saveLocalStore(db);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
