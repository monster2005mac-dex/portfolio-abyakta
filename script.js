/**
 * script.js — UI Interactions
 *
 * - Preloader dismissal (always resolves even without WebGL)
 * - Mobile nav hamburger toggle
 * - Smooth-scroll nav with active link highlighting (IntersectionObserver)
 * - 3D perspective card tilt + radial cursor spotlight on mousemove
 * - Reading progress bar & Back-to-Top button
 * - Scroll-reveal animations (IntersectionObserver)
 * - Combined filter + keyword search for S&AI PRs and 17 GitHub Repositories
 * - 3D Scene HUD controls (Pulse Core, Orbit 3D, Reset View)
 * - Project Architecture & Certificate Detail Modal (exposed via window.PortfolioUI)
 * - One-click Copy Email with toast notification + Print/Save CV button
 * - Optional live GitHub profile hydration with silent fallback
 */
(function () {
  'use strict';

  /* ── 0. Preloader Dismissal ──────────────────────────────── */
  const preloader = document.querySelector('.preloader');
  function dismissPreloader() {
    if (preloader) preloader.classList.add('loaded');
  }
  if (document.readyState === 'complete') {
    setTimeout(dismissPreloader, 350);
  } else {
    window.addEventListener('load', () => setTimeout(dismissPreloader, 450));
    setTimeout(dismissPreloader, 2500);
  }

  /* ── Toast Helper ────────────────────────────────────────── */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2400);
  }

  /* ── 1. Mobile Navigation ────────────────────────────────── */
  const burger = document.querySelector('.burger');
  const mobileNav = document.querySelector('.mobile-nav');
  const mobileLinks = document.querySelectorAll('.mobile-nav a');

  if (burger && mobileNav) {
    burger.addEventListener('click', () => {
      const isOpen = mobileNav.classList.toggle('open');
      burger.classList.toggle('open', isOpen);
      burger.setAttribute('aria-expanded', String(isOpen));
      document.body.style.overflow = isOpen ? 'hidden' : '';
    });

    mobileLinks.forEach((link) => {
      link.addEventListener('click', () => {
        burger.classList.remove('open');
        mobileNav.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      });
    });
  }

  /* ── 2. Active Nav Link (IntersectionObserver) ───────────── */
  const sections = document.querySelectorAll('.section[id]');
  const navLinks = document.querySelectorAll('.nav-links a');

  if (sections.length > 0 && navLinks.length > 0) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((link) => {
              link.classList.toggle(
                'active',
                link.getAttribute('href') === '#' + id
              );
            });
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );
    sections.forEach((s) => navObserver.observe(s));
  }

  /* ── 3. Reading Progress Bar & Back-to-Top ───────────────── */
  const progressBar = document.querySelector('.progress-bar');
  const backToTop = document.querySelector('.back-to-top');
  const header = document.querySelector('.site-header');
  let lastScroll = 0;

  window.addEventListener(
    'scroll',
    () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;

      if (progressBar) progressBar.style.width = pct + '%';
      if (backToTop) backToTop.classList.toggle('visible', scrollTop > 480);

      if (header) {
        header.classList.toggle('scrolled', scrollTop > 50);
        if (scrollTop > lastScroll && scrollTop > 300) {
          header.style.transform = 'translateY(-100%)';
        } else {
          header.style.transform = 'translateY(0)';
        }
        lastScroll = scrollTop;
      }
    },
    { passive: true }
  );

  if (backToTop) {
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ── 4. 3D Card Tilt & Radial Spotlight ──────────────────── */
  const hoverQuery = window.matchMedia('(hover: hover)');
  if (hoverQuery.matches) {
    document.querySelectorAll('.glass-card').forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / rect.width;
        const relY = (e.clientY - rect.top) / rect.height;
        card.style.setProperty('--mx', (relX - 0.5).toFixed(3));
        card.style.setProperty('--my', (relY - 0.5).toFixed(3));
        card.style.setProperty('--spot-x', (relX * 100).toFixed(1) + '%');
        card.style.setProperty('--spot-y', (relY * 100).toFixed(1) + '%');
      });
      card.addEventListener('mouseleave', () => {
        card.style.setProperty('--mx', '0');
        card.style.setProperty('--my', '0');
      });
    });
  }

  /* ── 5. Scroll-reveal Animations ─────────────────────────── */
  const revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length > 0) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ── 6. Combined Filter + Search Helper ──────────────────── */
  function setupFilterAndSearch({
    buttonSelector,
    filterAttr,
    searchInputId,
    cardSelector,
    emptyId,
    matchesFilter,
  }) {
    const btns = document.querySelectorAll(buttonSelector);
    const searchInput = document.getElementById(searchInputId);
    const cards = document.querySelectorAll(cardSelector);
    const emptyEl = document.getElementById(emptyId);
    let activeFilter = 'all';
    let query = '';

    function apply() {
      let visibleCount = 0;
      cards.forEach((card) => {
        const okFilter = matchesFilter(card, activeFilter);
        const text = (card.textContent || '').toLowerCase();
        const okQuery = !query || text.includes(query);
        const show = okFilter && okQuery;
        card.style.display = show ? '' : 'none';
        if (show) visibleCount += 1;
      });
      if (emptyEl) emptyEl.classList.toggle('visible', visibleCount === 0);
    }

    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset[filterAttr];
        btns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        apply();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        query = searchInput.value.trim().toLowerCase();
        apply();
      });
    }
  }

  setupFilterAndSearch({
    buttonSelector: '[data-pr-filter]',
    filterAttr: 'prFilter',
    searchInputId: 'pr-search',
    cardSelector: '.pr-card',
    emptyId: 'pr-empty',
    matchesFilter: (card, filter) =>
      filter === 'all' || (card.dataset.tags || '').includes(filter),
  });

  setupFilterAndSearch({
    buttonSelector: '[data-repo-filter]',
    filterAttr: 'repoFilter',
    searchInputId: 'repo-search',
    cardSelector: '.repo-card',
    emptyId: 'repo-empty',
    matchesFilter: (card, filter) => {
      if (filter === 'all') return true;
      if (filter === 'live') return Boolean(card.querySelector('.live-link'));
      return card.dataset.repoType === filter;
    },
  });

  /* ── 7. 3D Scene HUD Controls ────────────────────────────── */
  const pulseBtn = document.getElementById('hud-pulse');
  const orbitBtn = document.getElementById('hud-orbit');
  const resetBtn = document.getElementById('hud-reset');
  const hueWheel = document.getElementById('hue-wheel');
  let isOrbiting = false;

  if (hueWheel) {
    hueWheel.addEventListener('input', () => {
      document.documentElement.style.setProperty('--accent', hueWheel.value);
      document.documentElement.style.setProperty('--accent-soft', `color-mix(in srgb, ${hueWheel.value} 20%, white)`);
    });
  }

  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => {
      if (window.Portfolio3D) window.Portfolio3D.triggerPulse();
    });
  }

  if (orbitBtn) {
    orbitBtn.addEventListener('click', () => {
      isOrbiting = !isOrbiting;
      orbitBtn.classList.toggle('active', isOrbiting);
      orbitBtn.setAttribute('aria-pressed', String(isOrbiting));
      if (window.Portfolio3D) window.Portfolio3D.setOrbitMode(isOrbiting);
      if (isOrbiting) {
        showToast('Orbit Mode: Drag to rotate, scroll to zoom, click glowing nodes');
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (hueWheel) hueWheel.value = '#38bdf8';
      if (window.Portfolio3D) window.Portfolio3D.resetAccentColor();
      isOrbiting = false;
      if (orbitBtn) {
        orbitBtn.classList.remove('active');
        orbitBtn.setAttribute('aria-pressed', 'false');
      }
      if (window.Portfolio3D) {
        window.Portfolio3D.setOrbitMode(false);
        window.Portfolio3D.resetView();
      }
    });
  }

  /* ── 8. Case-Study & Certificate Modal ───────────────────── */
  const MODAL_ITEMS = {
    brandguard: {
      kicker: 'Case Study 01 · Governance, AI & Security',
      title: 'BrandGuard — Pre-Publication Brand Governance',
      overview:
        'A zero-build, multi-page brand governance platform where Creator, Reviewer, and Admin roles audit copy and creative against cited brand rules, resolve or dispute findings, and route exact versions through server-verified approval.',
      details: [
        '7 client modules: index.html, login.html, review.html, workflow.html, rules.html, insights.html, and about.html.',
        'Workspace-scoped Firestore collections (workspaces, brandRules, users, docs) enforced by firestore.rules and Firebase Admin scripts (bootstrap:admin, migrate:workspace).',
        '7 deterministic Node.js 24.x test suites (engine, ai, gemini, invitations, bootstrap-admin, csp, approval) plus firestore-rules.test.js.',
        'Vercel Serverless Functions (/api/approve, /api/invitations), sharp image processing, and isolated local demo roles (Creator, Reviewer, Admin).',
      ],
      links: [
        { label: 'GitHub Repository', url: 'https://github.com/monster2005mac-dex/brandguard' },
        { label: 'Live Vercel Demo', url: 'https://brandguard-ruby.vercel.app/' },
      ],
    },
    timetable: {
      kicker: 'Case Study 02 · Cross-Platform Monorepo',
      title: 'College Timetable — Web & Android Scheduler',
      overview:
        'A unified monorepo replacing static PDFs and scattered chat messages with synchronized desktop and native Android class schedule tracking.',
      details: [
        'web/: Next.js 14.2 + React 18 + TypeScript 5.6 frontend with Tailwind CSS, Lucide icons, Firebase 10, and Three.js 0.168.0.',
        'android/: Native Kotlin Android application configured with Gradle Kotlin DSL (build.gradle.kts).',
        'Maintained unified monorepo structure, pnpm lockfile hygiene, and cleanup PRs (#2, #17).',
      ],
      links: [
        { label: 'GitHub Monorepo', url: 'https://github.com/monster2005mac-dex/College-Timetable-Web' },
        { label: 'Standalone Android Repo', url: 'https://github.com/monster2005mac-dex/College-Timetable' },
      ],
    },
    snai: {
      kicker: 'Case Study 03 · AI/ML Developer Tooling',
      title: 'SnAI — Token & Embedding Lab',
      overview:
        'A zero-backend, browser-native interactive workspace that demystifies LLM tokenization, BPE merge order, vocabulary IDs, and 3D word embedding spaces.',
      details: [
        'Three-way tokenization comparison ("Same text, three ways to tokenize") with live token inspection.',
        'BPE merge-order trace ("Merges learned, in order") and compression curve ("Text length (tokens) vs merges").',
        'Interactive Vocabulary explorer and 3D Embeddings visualizer with selected-word inspection, running purely in HTML5, CSS3, and Vanilla JavaScript.',
      ],
      links: [
        { label: 'GitHub Repository', url: 'https://github.com/monster2005mac-dex/LLM-Tokenizer-SnAI' },
        { label: 'Live Demo', url: 'https://llmtoken-gold.vercel.app' },
      ],
    },
    codenexus: {
      kicker: 'Certificate of Merit · National Finalist',
      title: 'CodeNexus India 2026 — 15th Rank',
      overview:
        'Recognised as a National Finalist (15th Rank among 50 finalist ranks selected from 1,537 total teams) as Team Leader of ABYAKTA2023.',
      details: [
        'Event Dates: 2 – 13 November 2026 (Issued: 2026-11-28)',
        'Organised by: WeCode Coders · Title Sponsor: inkloom.',
        'Team / Leader: ABYAKTA2023 (Abyakta Prakash Pradhan)',
        'Certificate ID: CNX-U937R8',
      ],
      links: [
        { label: 'Verify Certificate Online', url: 'https://wecodecoders.in/verify/CNX-U937R8' },
      ],
    },
    hacktoberfest: {
      kicker: 'Certificate of Achievement · Open Source',
      title: "Hacktoberfest '26 — MLH + DEV · NST × ADYPU",
      overview:
        "Awarded Certificate of Achievement as Participant during Hacktoberfest '26 hosted by Newton School of Technology & Ajeenkya DY Patil University in partnership with Major League Hacking (MLH) and DEV.",
      details: [
        'Date: Oct 24–25, 2026',
        'Host Institution: Newton School of Technology · Ajeenkya DY Patil University, Pune',
        'Signatories: Mr. Himalay Reddy (Campus Head NST) & Mr. Gaurav Gehlot (Director Academics NST)',
      ],
      links: [],
    },
    codetitans: {
      kicker: 'Certificate of Participation · National Hackathon',
      title: 'CodeTitans India 2026 — Team Checkmate',
      overview:
        'Certified participant representing Newton School of Technology as Team Checkmate in CodeTitans India 2026 National Hackathon.',
      details: [
        'Team Name: Team Checkmate',
        'Organised by: WeCodeCoders · Platform: Unstop',
        'Institution: Newton School of Technology',
      ],
      links: [],
    },
    hacknowa: {
      kicker: 'Certificate of Participation · Global Hackathon',
      title: 'HackNowa Global Hackathon 2026',
      overview:
        'Certified participant representing Newton School of Technology in HackNowa Global Hackathon 2026.',
      details: [
        'Organised by: Innovation Hacks · Platform: Unstop',
        'Institution: Newton School of Technology',
      ],
      links: [],
    },
  };

  const modalBackdrop = document.getElementById('case-study-modal');
  const modalKicker = document.getElementById('modal-kicker');
  const modalTitle = document.getElementById('modal-title');
  const modalOverview = document.getElementById('modal-overview');
  const modalArch = document.getElementById('modal-arch');
  const modalActions = document.getElementById('modal-actions');
  const modalClose = document.getElementById('modal-close');

  function openModal(key) {
    const data = MODAL_ITEMS[key];
    if (!data || !modalBackdrop) return;
    modalKicker.textContent = data.kicker;
    modalTitle.textContent = data.title;
    modalOverview.textContent = data.overview;

    modalArch.textContent = '';
    data.details.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      modalArch.appendChild(li);
    });

    modalActions.textContent = '';
    data.links.forEach((lnk, idx) => {
      const a = document.createElement('a');
      a.href = lnk.url;
      a.className = idx === 0 ? 'btn btn-primary' : 'btn btn-glass';
      a.textContent = lnk.label + ' →';
      modalActions.appendChild(a);
    });

    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (modalClose) modalClose.focus();
  }

  function closeModal() {
    if (!modalBackdrop) return;
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  window.PortfolioUI = { openModal };

  document.querySelectorAll('[data-case-study]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.caseStudy));
  });
  if (modalClose) modalClose.addEventListener('click', closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  /* ── 9. Copy Email & Print CV ────────────────────────────── */
  const copyEmailBtn = document.getElementById('copy-email-btn');
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', async () => {
      const email = 'abyakta2023@gmail.com';
      try {
        await navigator.clipboard.writeText(email);
        showToast('Copied ' + email + ' to clipboard');
      } catch (_) {
        showToast('Email: ' + email);
      }
    });
  }

  const printCvBtn = document.getElementById('print-cv-btn');
  if (printCvBtn) {
    printCvBtn.addEventListener('click', () => window.print());
  }

  /* ── 10. Optional Live GitHub Stats Hydration ────────────── */
  const statRepos = document.getElementById('stat-repos');
  if (statRepos && typeof AbortController === 'function') {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    fetch('https://api.github.com/users/monster2005mac-dex', {
      signal: ctrl.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        clearTimeout(timer);
        if (data && typeof data.public_repos === 'number') {
          statRepos.textContent = String(data.public_repos);
        }
      })
      .catch(() => {
        clearTimeout(timer);
      });
  }

  /* ── 11. Smooth Scroll for anchor links ──────────────────── */
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href');
      if (href === '#') return;
      const target = document.querySelector(href);
      if (target) {
        e.preventDefault();
        const headerH = header ? header.offsetHeight : 0;
        const top =
          target.getBoundingClientRect().top + window.scrollY - headerH - 20;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    });
  });
})();
