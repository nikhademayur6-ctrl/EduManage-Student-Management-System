# EduManage — Student Management System

**Tagline:** *Smart Education Management. Simplified.*  
**Designed & Developed by Mayur Nikhade**

EduManage is a full-stack education management platform built for schools, colleges, and universities to unify student administration, faculty scheduling, daily attendance, examinations, automated grading, fee ledgers, assignments, announcements, and analytics.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, jsPDF + AutoTable
- **Backend:** Node.js, Express.js REST API, Zod Validation, `crypto.scrypt` Password Hashing, HMAC-SHA256 Bearer Session Tokens
- **Database:** Supabase PostgreSQL (`pg` + `@supabase/supabase-js`) with Prisma Schema (`prisma/schema.prisma`) & SQL Migrations (`supabase/migrations/001_init.sql`)

---

## Quick Start & Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and populate your Supabase PostgreSQL credentials:
   ```env
   DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres"
   SUPABASE_URL="https://[project-ref].supabase.co"
   SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
   SESSION_SECRET="your-random-32-byte-secret"
   ```

3. **Run Supabase / Prisma SQL Migration & Seed:**
   - Execute `supabase/migrations/001_init.sql` in the Supabase SQL Editor (or run `npx prisma db push` if using Prisma CLI).
   - Seed initial institutional data:
     ```bash
     npx tsx prisma/seed.ts
     ```

4. **Start the full-stack server:**
   ```bash
   npm run dev
   ```
   The application runs on `http://localhost:3000`.

---

## Demo Portal Credentials

| Role    | Email                      | Password       |
|---------|----------------------------|----------------|
| Admin   | `admin@edumanage.edu`      | `Admin@1234`   |
| Teacher | `teacher@edumanage.edu`    | `Teacher@1234` |
| Student | `student@edumanage.edu`    | `Student@1234` |

---

## REST API Reference

- **Auth:** `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/change-password`
- **Dashboard:** `GET /api/dashboard` (role-scoped statistics & Recharts datasets)
- **Students:** `GET/POST /api/students`, `PATCH/DELETE /api/students/:id`
- **Teachers:** `GET/POST /api/teachers`, `PATCH/DELETE /api/teachers/:id`
- **Academics:** `GET /api/academics`, `POST/DELETE /api/departments`, `POST/DELETE /api/courses`, `POST/DELETE /api/classes`, `POST /api/subjects`, `POST /api/academic-years`
- **Attendance:** `GET /api/attendance`, `POST /api/attendance/bulk` (prevents duplicate `(student, class, date)` records)
- **Exams & Results:** `GET/POST /api/examinations`, `POST /api/examinations/:id/marks` (auto-grades & publishes)
- **Fees & Receipts:** `GET /api/fees`, `POST /api/fees/structures`, `POST /api/fees/:id/pay`, `POST /api/fees/:id/remind`
- **Timetable:** `GET/POST/DELETE /api/timetable` (prevents teacher, room, and class overlaps)
- **Assignments:** `GET/POST /api/assignments`, `POST /api/assignments/:id/submit`, `PATCH /api/assignments/submissions/:id/grade`
- **Notices & Reports:** `GET/POST/DELETE /api/announcements`, `GET/PATCH /api/notifications`, `GET /api/reports`, `GET/PATCH /api/users`, `GET/PATCH /api/settings`

---

© 2026 EduManage. Designed & Developed by Mayur Nikhade. All Rights Reserved.
