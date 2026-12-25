'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, BookOpen, Cap, Chart, Clipboard, Grid, Home, Lock, Shield, Ticket, Wallet, WhatsApp } from '@/components/icons';
import { TERMS } from '@/lib/labels';

const GROUPS = [
  {
    title: 'نظرة عامة',
    items: [{ href: '/admin', label: 'الرئيسية', icon: Chart, exact: true }],
  },
  {
    title: 'المحتوى',
    items: [
      { href: '/admin/subjects', label: 'المواد', icon: Grid, superOnly: true },
      { href: '/admin/teachers', label: 'المدرّسون', icon: Cap, superOnly: true },
      { href: '/admin/courses', label: TERMS.course.theMany, icon: BookOpen },
      { href: '/admin/exams', label: 'الامتحانات', icon: Clipboard },
      { href: '/admin/bank', label: 'بنك الأسئلة', icon: BookOpen },
      { href: '/admin/subscriptions', label: 'طلبات الاشتراك', icon: Ticket },
      { href: '/admin/broadcasts', label: 'الرسائل والبث', icon: Bell },
      { href: '/admin/senders', label: 'بوتات الواتساب', icon: WhatsApp },
      { href: '/admin/homework', label: 'الواجبات', icon: Clipboard },
    ],
  },
  {
    title: 'الطلاب',
    items: [
      { href: '/admin/students', label: 'الطلاب والاشتراكات', icon: Cap },
      { href: '/admin/parents', label: 'أولياء الأمور', icon: Shield, superOnly: true },
      { href: '/admin/activity', label: 'سجل النشاط', icon: Chart, superOnly: true },
      { href: '/admin/codes', label: 'أكواد الاشتراك', icon: Ticket, superOnly: true },
      { href: '/admin/admins', label: 'حسابات الإدارة', icon: Shield, superOnly: true },
      { href: '/admin/security', label: 'أمان الحساب', icon: Lock, superOnly: true },
      { href: '/admin/wallet', label: 'المحفظة', icon: Chart, superOnly: true },
    ],
  },
  {
    title: 'الموقع',
    items: [
      { href: '/admin/health', label: 'صحة النظام', icon: Chart, superOnly: true },
      { href: '/admin/settings', label: 'الإعدادات', icon: Grid, superOnly: true },
      { href: '/', label: 'فتح الموقع', icon: Home, external: true },
    ],
  },
];

export default function AdminSidebar({ scope = null }) {
  const isSuper = !scope || scope.level === 'super';
  const pathname = usePathname() || '/admin';
  const [open, setOpen] = useState(false);

  // أي انتقال بين صفحة وصفحة بيقفل القائمة على الموبايل
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (item) => {
    if (item.external) return false;
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <>
    <button
      className="admin-menu-btn"
      type="button"
      aria-expanded={open}
      aria-controls="admin-side-nav"
      onClick={() => setOpen((value) => !value)}
    >
      <Grid />
      قائمة اللوحة
      <span className={`admin-menu-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
    </button>

    <nav id="admin-side-nav" className={`admin-side${open ? ' is-open' : ''}`} aria-label="لوحة التحكم">
      {GROUPS.map((group) => {
        const items = group.items.filter((item) => isSuper || !item.superOnly);
        if (!items.length) return null;
        return (
        <div key={group.title}>
          <div className="side-title">{group.title}</div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.href}
                href={item.href}
                className={`side-link${isActive(item) ? ' is-active' : ''}`}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
              >
                <Icon />
                {item.label}
              </a>
            );
          })}
        </div>
        );
      })}
    </nav>
    </>
  );
}
