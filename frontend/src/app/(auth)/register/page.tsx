'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth.store';
import styles from '../auth.module.css';

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading, error, clearError } = useAuthStore();

  const [form, setForm] = useState({
    email: '',
    username: '',
    password: '',
    displayName: '',
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();

    try {
      await register(form);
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

        <h1 className={styles['auth-card__title']}>Create your account</h1>
        <p className={styles['auth-card__subtitle']}>
          Join the vibe. It takes 30 seconds.
        </p>

        {error && (
          <div className={styles['auth-form__error-banner']}>{error}</div>
        )}

        <form className={styles['auth-form']} onSubmit={handleSubmit}>
          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="register-displayName">
              Display Name
            </label>
            <input
              id="register-displayName"
              className="input"
              type="text"
              placeholder="How should we call you?"
              value={form.displayName}
              onChange={(e) =>
                setForm({ ...form, displayName: e.target.value })
              }
            />
          </div>

          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="register-username">
              Username
            </label>
            <input
              id="register-username"
              className="input"
              type="text"
              placeholder="your_username"
              required
              value={form.username}
              onChange={(e) =>
                setForm({ ...form, username: e.target.value })
              }
            />
          </div>

          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="register-email">
              Email
            </label>
            <input
              id="register-email"
              className="input"
              type="email"
              placeholder="you@example.com"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className={styles['auth-form__group']}>
            <label className="input-label" htmlFor="register-password">
              Password
            </label>
            <input
              id="register-password"
              className="input"
              type="password"
              placeholder="At least 8 characters"
              required
              minLength={8}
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
            {isLoading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className={styles['auth-form__divider']}>
          Already have an account?{' '}
          <Link href="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}
