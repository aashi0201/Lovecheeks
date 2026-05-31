'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth.store';
import styles from '../auth.module.css';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();

  const [form, setForm] = useState({
    email: '',
    password: '',
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();

    try {
      await login(form);
      router.push('/rooms');
    } catch {
      // Error is handled by the store
    }
  };

  return (
    <div className={styles['auth-page']}>
      <div className={styles['auth-page__bg']}>
        <div
          className={`${styles['auth-page__bg-orb']} ${styles['auth-page__bg-orb--1']}`}
        />
        <div
          className={`${styles['auth-page__bg-orb']} ${styles['auth-page__bg-orb--2']}`}
        />
      </div>

      <div className={`glass-card ${styles['auth-card']}`}>
        <div className={styles['auth-card__logo']}>
          <div className={styles['auth-card__logo-icon']}>✦</div>
          <span className={styles['auth-card__logo-text']}>Cuple</span>
        </div>

        <h1 className={styles['auth-card__title']}>Welcome back</h1>
        <p className={styles['auth-card__subtitle']}>
          Pick up right where you left off.
        </p>

        {error && (
          <div className={styles['auth-form__error-banner']}>{error}</div>
        )}

        <form className={styles['auth-form']} onSubmit={handleSubmit}>
          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              className="input"
              type="email"
              placeholder="you@example.com"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              className="input"
              type="password"
              placeholder="Your password"
              required
              value={form.password}
              onChange={(e) =>
                setForm({ ...form, password: e.target.value })
              }
            />
          </div>

          <button
            type="submit"
            className={`btn btn-primary btn-lg ${styles['auth-form__submit']}`}
            disabled={isLoading}
          >
            {isLoading ? 'Logging in...' : 'Log In'}
          </button>
        </form>

        <p className={styles['auth-form__divider']}>
          Don&apos;t have an account?{' '}
          <Link href="/register">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
