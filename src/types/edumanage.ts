export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type AcademicStatus = 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'SUSPENDED';
export type EmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
export type ExamStatus = 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'PUBLISHED';
export type FeeStatus = 'PAID' | 'PENDING' | 'PARTIALLY_PAID' | 'OVERDUE';
export type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'GRADED' | 'LATE';

export interface RoleRecord {
  id: string;
  name: UserRole;
  description: string;
  permissions: string[];
}

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  roleName: UserRole;
  avatarUrl?: string;
  phone?: string;
  isActive: boolean;
  createdAt: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  headName: string;
  description: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  credits: number;
  duration: string;
  departmentId: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  section: string;
  semester: number;
  roomNumber: string;
  capacity: number;
  departmentId: string;
  courseId: string;
  academicYearId: string;
  classTeacherId?: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  credits: number;
  courseId: string;
  teacherId?: string;
}

export interface Student {
  id: string;
  studentCode: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: Gender;
  address: string;
  photoUrl?: string;
  admissionDate: string;
  rollNumber: string;
  guardianName: string;
  guardianContact: string;
  status: AcademicStatus;
  departmentId: string;
  courseId: string;
  classId: string;
  academicYearId: string;
}

export interface Teacher {
  id: string;
  teacherCode: string;
  userId: string;
  fullName: string;
  email: string;
  contactNumber: string;
  qualification: string;
  joiningDate: string;
  photoUrl?: string;
  employmentStatus: EmploymentStatus;
  departmentId: string;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  remarks?: string;
  studentId: string;
  classId: string;
  teacherId?: string;
  createdAt: string;
}

export interface ExamSubject {
  id: string;
  examinationId: string;
  subjectId: string;
  examDate: string;
  maxMarks: number;
  passMarks: number;
}

export interface Examination {
  id: string;
  title: string;
  examType: string;
  startDate: string;
  endDate: string;
  status: ExamStatus;
  classId: string;
  academicYearId: string;
  subjects: ExamSubject[];
}

export interface ExamResult {
  id: string;
  examinationId: string;
  examSubjectId: string;
  subjectId: string;
  studentId: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  passed: boolean;
  published: boolean;
  remarks?: string;
}

export interface GradingRule {
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gpa: number;
  label: string;
}

export interface FeeStructure {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  frequency: string;
  courseId: string;
  academicYearId: string;
}

export interface Payment {
  id: string;
  receiptNumber: string;
  studentFeeId: string;
  amount: number;
  method: string;
  referenceNo?: string;
  paidAt: string;
  notes?: string;
}

export interface StudentFee {
  id: string;
  studentId: string;
  feeStructureId: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: FeeStatus;
  payments: Payment[];
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  startTime: string;
  endTime: string;
  room: string;
  classId: string;
  subjectId: string;
  teacherId: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  maxScore: number;
  attachmentName?: string;
  attachmentUrl?: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  createdAt: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  content: string;
  fileName?: string;
  fileUrl?: string;
  score?: number;
  feedback?: string;
  status: SubmissionStatus;
  submittedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  targetRole: 'ALL' | 'TEACHER' | 'STUDENT' | 'CLASS';
  targetClassId?: string;
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  authorId: string;
  authorName: string;
  publishedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId?: string;
  details: string;
  createdAt: string;
}

export interface InstitutionSettings {
  institutionName: string;
  institutionCode: string;
  address: string;
  contactEmail: string;
  allowSelfRegistration: boolean;
  defaultCurrency: string;
  gradingScale: GradingRule[];
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  institution: string;
  message: string;
  createdAt: string;
}
