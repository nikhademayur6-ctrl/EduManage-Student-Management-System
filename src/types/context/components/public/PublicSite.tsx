import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  GraduationCap,
  Users,
  CalendarCheck,
  BarChart3,
  ShieldCheck,
  CreditCard,
  Clock,
  FileSpreadsheet,
  Mail,
  Building2,
  CheckCircle2,
  Menu,
  X,
} from 'lucide-react';
import { Button, EduManageLogo, GlassCard, Input, Textarea } from '../ui/Primitives';
import { useToast } from '../../context/ToastContext';

export type PublicPage = 'landing' | 'features' | 'about' | 'contact';

const DEVELOPER_PHOTO_URL = '/assets/aistudio/Screenshot_20261202_152540_cd8bd016.jpg';

function DeveloperCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-white/10 p-6 sm:p-8 lg:p-10">
      <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-8 items-center">
        <div className="mx-auto md:mx-0">
          <div className="p-[2px] rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 shadow-2xl shadow-indigo-500/20">
            <div className="rounded-[14px] overflow-hidden bg-[#070B16] w-52 h-60 sm:w-56 sm:h-64">
              <img
                src={DEVELOPER_PHOTO_URL}
                alt="Mayur Nikhade — Full-Stack Developer"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="text-xs font-medium text-cyan-300 tracking-wide">
            Designed &amp; Developed by Mayur Nikhade
          </div>
          <div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Mayur Nikhade
            </h3>
            <p className="text-sm text-indigo-300 mt-1">
              Full-Stack Developer · Creator of EduManage
            </p>
          </div>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
            “Building innovative digital solutions through technology.” EduManage was engineered to
            unify institutional administration—combining role-based academic workflows, real-time
            attendance, automated grading, fee ledgers, and analytics into one resilient platform.
          </p>
          {!compact && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400 font-mono">
              <span>React.js &amp; Next.js Architecture</span>
              <span aria-hidden="true">·</span>
              <span>TypeScript</span>
              <span aria-hidden="true">·</span>
              <span>Node.js</span>
              <span aria-hidden="true">·</span>
              <span>PostgreSQL / Supabase</span>
              <span aria-hidden="true">·</span>
              <span>Prisma ORM</span>
              <span aria-hidden="true">·</span>
              <span>Tailwind CSS</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PublicSite({
  activePage,
  onNavigate,
  onOpenAuth,
}: {
  activePage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}) {
  const { showToast } = useToast();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [instStats, setInstStats] = useState({
    studentsCount: 10,
    teachersCount: 4,
    departmentsCount: 4,
    coursesCount: 4,
  });
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    institution: '',
    message: '',
  });
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);

  useEffect(() => {
    fetch('/api/public/institution')
      .then((r) => r.json())
      .then((d) => {
        if (d.studentsCount !== undefined) setInstStats(d);
      })
      .catch(() => {});
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit inquiry');
      setSentSuccess(true);
      setContactForm({ name: '', email: '', institution: '', message: '' });
      showToast('Inquiry submitted successfully.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission error', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#050811] via-[#090F1F] to-[#050811] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 Zones */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060913]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button onClick={() => onNavigate('landing')} className="text-left">
            <EduManageLogo />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <button
              onClick={() => onNavigate('landing')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'landing' ? 'text-cyan-300' : ''
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => onNavigate('features')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'features' ? 'text-cyan-300' : ''
              }`}
            >
              Features
            </button>
            <button
              onClick={() => onNavigate('about')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'about' ? 'text-cyan-300' : ''
              }`}
            >
              About
            </button>
            <button
              onClick={() => onNavigate('contact')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'contact' ? 'text-cyan-300' : ''
              }`}
            >
              Contact
            </button>
            <button
              onClick={() => onOpenAuth('login')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Button size="sm" onClick={() => onOpenAuth('login')}>
              Get Started
            </Button>
            <button
              onClick={() => setMobileMenu((m) => !m)}
              className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-white/10"
              aria-label="Toggle menu"
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-white/10 bg-[#080E1C] px-4 py-3 flex flex-col gap-2">
            {(['landing', 'features', 'about', 'contact'] as PublicPage[]).map((pg) => (
              <button
                key={pg}
                onClick={() => {
                  onNavigate(pg);
                  setMobileMenu(false);
                }}
                className="text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/5 capitalize"
              >
                {pg === 'landing' ? 'Overview' : pg}
              </button>
            ))}
            <button
              onClick={() => {
                onOpenAuth('login');
                setMobileMenu(false);
              }}
              className="text-left px-3 py-2 rounded-lg text-sm text-cyan-300 hover:bg-white/5"
            >
              Sign In to Portal
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {activePage === 'landing' && (
          <>
            {/* 1. Hero Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <div className="text-xs font-medium text-cyan-300 tracking-wide">
                    Enterprise Education Management Platform
                  </div>
                  <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold text-white tracking-tight leading-[1.08] text-balance">
                    Smart Education Management. Simplified.
                  </h1>
                  <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                    EduManage centralizes student enrollment, faculty coordination, daily attendance,
                    automated exam grading, fee ledgers, and academic analytics for modern schools,
                    colleges, and universities.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <Button size="lg" onClick={() => onOpenAuth('login')}>
                      Get Started
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                    <Button size="lg" variant="secondary" onClick={() => onNavigate('features')}>
                      Explore Features
                    </Button>
                  </div>
                  <div className="pt-4 border-t border-white/10 grid grid-cols-3 gap-4 max-w-md">
                    <div>
                      <div className="font-display text-2xl font-bold text-white tabular-nums">3</div>
                      <div className="text-xs text-slate-400">Role Portals</div>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-bold text-white tabular-nums">
                        {instStats.departmentsCount}
                      </div>
                      <div className="text-xs text-slate-400">Departments</div>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-bold text-white tabular-nums">
                        100%
                      </div>
                      <div className="text-xs text-slate-400">Audit Logged</div>
                    </div>
                  </div>
                </div>

                {/* Dashboard Preview Window */}
                <div className="lg:col-span-6">
                  <div className="rounded-2xl bg-slate-900/80 border border-white/15 shadow-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/10 bg-slate-950/80 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">
                        EduManage Executive Console
                      </span>
                      <span className="text-xs text-cyan-300 font-mono tabular-nums">
                        Academic Term 2026-2027
                      </span>
                    </div>
                    <div className="p-5 space-y-5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                          <div className="text-[11px] text-slate-400">Enrolled Students</div>
                          <div className="font-display text-xl font-bold text-white tabular-nums mt-1">
                            {instStats.studentsCount}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                          <div className="text-[11px] text-slate-400">Active Faculty</div>
                          <div className="font-display text-xl font-bold text-white tabular-nums mt-1">
                            {instStats.teachersCount}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                          <div className="text-[11px] text-slate-400">Attendance Rate</div>
                          <div className="font-display text-xl font-bold text-emerald-400 tabular-nums mt-1">
                            91.4%
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                          <div className="text-[11px] text-slate-400">Programs</div>
                          <div className="font-display text-xl font-bold text-cyan-300 tabular-nums mt-1">
                            {instStats.coursesCount}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-950/60 border border-white/10 p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-200">Department Enrollment Share</span>
                          <span className="text-slate-400 font-mono">Live Snapshot</span>
                        </div>
                        {[
                          { name: 'Computer Science & Engineering', pct: 50, color: 'bg-indigo-500' },
                          { name: 'Data Science & AI', pct: 20, color: 'bg-cyan-400' },
                          { name: 'Electronics & Communication', pct: 20, color: 'bg-blue-500' },
                          { name: 'Business Administration', pct: 10, color: 'bg-violet-400' },
                        ].map((row) => (
                          <div key={row.name} className="space-y-1">
                            <div className="flex justify-between text-xs text-slate-300">
                              <span>{row.name}</span>
                              <span className="font-mono tabular-nums">{row.pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                              <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Platform Capabilities Asymmetric Grid */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10">
              <div className="max-w-2xl mb-10 space-y-2">
                <div className="text-xs font-medium text-cyan-300">Core Capabilities</div>
                <h2 className="font-display text-3xl font-bold text-white tracking-tight text-balance">
                  Every institutional workflow connected to one database
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <GlassCard className="md:col-span-2 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-3 text-indigo-300">
                    <GraduationCap className="w-5 h-5" />
                    <span className="font-display font-semibold text-lg text-white">
                      01. Student Lifecycle &amp; Enrollment Registry
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Manage student admissions, unique IDs, guardian contacts, class roll numbers,
                    profile photographs, and instant CSV exports with search and academic year
                    filtering.
                  </p>
                </GlassCard>

                <GlassCard className="flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-3 text-cyan-300">
                    <Users className="w-5 h-5" />
                    <span className="font-display font-semibold text-lg text-white">
                      02. Faculty &amp; Schedules
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Assign departments, subjects, and homeroom classes while automatically preventing
                    teacher and room timetable collisions.
                  </p>
                </GlassCard>

                <GlassCard className="flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-3 text-emerald-300">
                    <CalendarCheck className="w-5 h-5" />
                    <span className="font-display font-semibold text-lg text-white">
                      03. Session Attendance
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Bulk class attendance for Present, Absent, Late, and Excused statuses with
                    duplicate-session safeguards and percentage tracking.
                  </p>
                </GlassCard>

                <GlassCard className="md:col-span-2 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-3 text-blue-300">
                    <BarChart3 className="w-5 h-5" />
                    <span className="font-display font-semibold text-lg text-white">
                      04. Examinations, Automated Grading &amp; Financial Ledgers
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Configure institutional grading scales, compute pass/fail statuses automatically,
                    publish student report cards, track tuition installments, and generate
                    downloadable PDF receipts and reports.
                  </p>
                </GlassCard>
              </div>
            </section>

            {/* 3. Dedicated Domain Spotlights (Student, Teacher, Attendance, Analytics, Security) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10 space-y-12">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                <GlassCard className="space-y-4">
                  <div className="flex items-center gap-2.5 text-cyan-300 text-sm font-semibold">
                    <ShieldCheck className="w-5 h-5" />
                    <span>Enterprise Security &amp; Role-Based Access</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Strict server-side isolation for Admin, Teacher &amp; Student portals
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Passwords are salted and hashed with scrypt, session tokens are HMAC-signed,
                    and every API endpoint verifies role ownership. Students only see their own
                    published results and fee invoices; teachers only manage assigned classes.
                  </p>
                </GlassCard>

                <GlassCard className="space-y-4">
                  <div className="flex items-center gap-2.5 text-indigo-300 text-sm font-semibold">
                    <CreditCard className="w-5 h-5" />
                    <span>Analytics, Fee Receipts &amp; Audit Trails</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Real-time charts, PDF report cards, and immutable audit logging
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Track attendance trends, department enrollment, subject performance, and fee
                    collection in Recharts visualizations—with one-click CSV and PDF exports across
                    every institutional report.
                  </p>
                </GlassCard>
              </div>
            </section>

            {/* 4. Developer Introduction Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10">
              <div className="mb-8 space-y-2">
                <div className="text-xs font-medium text-cyan-300">Engineering &amp; Craft</div>
                <h2 className="font-display text-3xl font-bold text-white tracking-tight">
                  Meet the Developer
                </h2>
              </div>
              <DeveloperCard />
            </section>
          </>
        )}

        {activePage === 'features' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-10">
            <div className="max-w-2xl space-y-3">
              <div className="text-xs font-medium text-cyan-300">Platform Architecture</div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Complete Modular Suite for Educational Institutions
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Every module in EduManage is connected to a centralized relational schema with
                server-side validation and audit trails.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                { icon: <GraduationCap className="w-5 h-5" />, title: 'Student Management', desc: 'Full CRUD registry, photo uploads, guardian records, roll numbers, and CSV exports.' },
                { icon: <Users className="w-5 h-5" />, title: 'Teacher Management', desc: 'Faculty profiles, qualification tracking, subject allocation, and class assignments.' },
                { icon: <CalendarCheck className="w-5 h-5" />, title: 'Attendance System', desc: 'Bulk daily attendance with duplicate-prevention and monthly percentage analytics.' },
                { icon: <FileSpreadsheet className="w-5 h-5" />, title: 'Exams & Automated Grading', desc: 'Configurable grading rules, automatic pass/fail computation, and PDF report cards.' },
                { icon: <CreditCard className="w-5 h-5" />, title: 'Fees & Receipts', desc: 'Course fee structures, partial payments, overdue tracking, reminders, and PDF receipts.' },
                { icon: <Clock className="w-5 h-5" />, title: 'Conflict-Free Timetable', desc: 'Weekly scheduling with automatic teacher, classroom, and class collision detection.' },
                { icon: <BarChart3 className="w-5 h-5" />, title: 'Reports & Analytics', desc: 'Interactive Recharts dashboards and filterable CSV/PDF institutional exports.' },
                { icon: <ShieldCheck className="w-5 h-5" />, title: 'RBAC & Audit Logs', desc: 'Admin, Teacher, and Student portals with server-enforced permissions and logs.' },
              ].map((feat) => (
                <GlassCard key={feat.title} className="space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-cyan-300">
                    {feat.icon}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">{feat.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{feat.desc}</p>
                </GlassCard>
              ))}
            </div>

            <div className="pt-4">
              <Button size="lg" onClick={() => onOpenAuth('login')}>
                Launch Live Portal
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </section>
        )}

        {activePage === 'about' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-12">
            <div className="max-w-3xl space-y-4">
              <div className="text-xs font-medium text-cyan-300">About EduManage</div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                Modernizing Campus Operations Through Clean Engineering
              </h1>
              <p className="text-slate-300 text-base leading-relaxed">
                EduManage replaces fragmented spreadsheets and disconnected campus tools with a
                unified, role-aware digital system. Administrators oversee institutional health,
                teachers focus on instruction and assessment, and students track their academic
                progress transparently.
              </p>
            </div>

            <DeveloperCard />
          </section>
        )}

        {activePage === 'contact' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-8">
            <div className="space-y-2">
              <div className="text-xs font-medium text-cyan-300">Institutional Inquiries</div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Contact the EduManage Team
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Interested in deploying EduManage for your school, college, or university? Send us a
                message below.
              </p>
            </div>

            <GlassCard className="p-6 sm:p-8">
              {sentSuccess ? (
                <div className="py-8 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <h3 className="font-display text-xl font-semibold text-white">
                    Message Received
                  </h3>
                  <p className="text-sm text-slate-300">
                    Thank you for contacting EduManage. Your inquiry has been logged in our system.
                  </p>
                  <Button variant="secondary" onClick={() => setSentSuccess(false)}>
                    Send Another Inquiry
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Your Name"
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Dr. Priya Menon"
                    />
                    <Input
                      label="Work Email"
                      type="email"
                      required
                      value={contactForm.email}
                      onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="registrar@university.edu"
                    />
                  </div>
                  <Input
                    label="Institution Name"
                    required
                    value={contactForm.institution}
                    onChange={(e) => setContactForm((f) => ({ ...f, institution: e.target.value }))}
                    placeholder="National Institute of Science"
                  />
                  <Textarea
                    label="How can we help?"
                    rows={4}
                    required
                    value={contactForm.message}
                    onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="Tell us about your student enrollment volume and deployment requirements..."
                  />
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Building2 className="w-4 h-4" />
                      <span>Direct inquiry persistence</span>
                    </div>
                    <Button type="submit" disabled={sending}>
                      <Mail className="w-4 h-4" />
                      {sending ? 'Sending...' : 'Submit Inquiry'}
                    </Button>
                  </div>
                </form>
              )}
            </GlassCard>
          </section>
        )}
      </main>

      <footer className="border-t border-white/10 bg-slate-950/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <EduManageLogo />
          </div>
          <p className="text-center">
            © 2026 EduManage. Designed &amp; Developed by Mayur Nikhade. All Rights Reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
