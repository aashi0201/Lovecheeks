import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Cuple — Where Vibes Come Alive',
  description:
    'Create ambient rooms, chat in real-time, and connect with your people. Each room has its own vibe. Built for the way you actually hang out online.',
};

const FEATURES = [
  {
    icon: '🎨',
    title: 'Vibe Rooms',
    description:
      'Every room has its own mood — Midnight, Sunset, Forest, Neon, Ocean, or Cozy. Pick a vibe and the entire UI transforms to match the energy.',
  },
  {
    icon: '💬',
    title: 'Instant Real-time Chat',
    description:
      'Messages appear instantly via WebSocket. Typing indicators, emoji reactions, and smooth animations make every conversation feel alive.',
  },
  {
    icon: '📱',
    title: 'QR Instant Join',
    description:
      'Create a room, share a QR code. Friends scan it and they\'re in — no signup friction. Perfect for IRL hangouts and study sessions.',
  },
  {
    icon: '😊',
    title: 'Status Moods',
    description:
      'Let people know how you want to interact. Vibing? Studying? Open to talk? Your mood badge tells friends your availability at a glance.',
  },
  {
    icon: '🎬',
    title: 'Watch Together',
    description:
      'Synchronized video playback with chat. Play, pause, and seek — everyone stays in sync. Like a virtual movie night, but better.',
  },
  {
    icon: '📞',
    title: 'Voice & Video Calls',
    description:
      'Crystal-clear calls powered by LiveKit. Screen share, camera toggle, and group calls — all within your room.',
  },
];

const VIBES = [
  { name: 'midnight', emoji: '🌙', label: 'Midnight' },
  { name: 'sunset', emoji: '🌅', label: 'Sunset' },
  { name: 'forest', emoji: '🌲', label: 'Forest' },
  { name: 'neon', emoji: '💜', label: 'Neon' },
  { name: 'ocean', emoji: '🌊', label: 'Ocean' },
  { name: 'cozy', emoji: '☕', label: 'Cozy' },
];

export default function LandingPage() {
  return (
    <div className={styles.landing}>
      {/* Ambient Background */}
      <div className={styles['landing__bg']}>
        <div className={`${styles['landing__bg-orb']} ${styles['landing__bg-orb--1']}`} />
        <div className={`${styles['landing__bg-orb']} ${styles['landing__bg-orb--2']}`} />
        <div className={`${styles['landing__bg-orb']} ${styles['landing__bg-orb--3']}`} />
      </div>

      {/* Navigation */}
      <nav className={styles['landing__nav']}>
        <div className={styles['landing__logo']}>
          <div className={styles['landing__logo-icon']}>✦</div>
          <span className={styles['landing__logo-text']}>Cuple</span>
        </div>
        <div className={styles['landing__nav-links']}>
          <Link href="/login" className="btn btn-ghost">
            Log In
          </Link>
          <Link href="/register" className="btn btn-primary">
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className={styles['landing__hero']}>
        <div className={styles['landing__badge']}>
          <span className={styles['landing__badge-dot']} />
          Now in Early Access
        </div>

        <h1 className={styles['landing__title']}>
          Your Space.
          <br />
          Your{' '}
          <span className={styles['landing__title-accent']}>Vibe</span>.
        </h1>

        <p className={styles['landing__subtitle']}>
          Create rooms with ambient themes, chat in real-time, and hang out with
          your people. Each room feels different because every group is different.
        </p>

        <div className={styles['landing__cta']}>
          <Link href="/register" className="btn btn-primary btn-lg">
            Create Your First Room
          </Link>
          <Link href="#features" className="btn btn-secondary btn-lg">
            See Features
          </Link>
        </div>
      </section>

      {/* Features */}
      <section id="features" className={styles['landing__features']}>
        <p className={styles['landing__section-label']}>Features</p>
        <h2 className={styles['landing__section-title']}>
          Everything you need, nothing you don&apos;t
        </h2>

        <div className={styles['landing__features-grid']}>
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className={`glass-card ${styles['landing__feature-card']}`}
            >
              <div className={styles['landing__feature-icon']}>
                {feature.icon}
              </div>
              <h3 className={styles['landing__feature-title']}>
                {feature.title}
              </h3>
              <p className={styles['landing__feature-desc']}>
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Vibe Showcase */}
      <section className={styles['landing__vibes']}>
        <p className={styles['landing__section-label']}>Themes</p>
        <h2 className={styles['landing__section-title']}>
          Choose your vibe
        </h2>

        <div className={styles['landing__vibes-grid']}>
          {VIBES.map((vibe) => (
            <div
              key={vibe.name}
              className={`${styles['landing__vibe-card']} ${styles[`landing__vibe-card--${vibe.name}`]}`}
            >
              <span className={styles['landing__vibe-emoji']}>
                {vibe.emoji}
              </span>
              <span className={styles['landing__vibe-name']}>
                {vibe.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className={styles['landing__footer']}>
        <p className={styles['landing__footer-text']}>
          © 2026 Cuple. Built with ❤️ for people who actually hang out online.
        </p>
      </footer>
    </div>
  );
}
