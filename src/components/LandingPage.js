import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/LandingPage.css';
import {
  randomScrambleChar,
  SCRAMBLE_START_INTERVAL_MS as CHAR_START_INTERVAL_MS,
  SCRAMBLE_MIN_MS as MIN_SCRAMBLE_MS,
  SCRAMBLE_EXTRA_MS as EXTRA_SCRAMBLE_MS,
} from '../utils/decrypt';

function useDecryptedText(text, { animate, delay = 0 }) {
  const [display, setDisplay] = useState(animate ? '' : text);

  useEffect(() => {
    if (!animate) {
      setDisplay(text);
      return undefined;
    }

    const queue = text.split('').map((char, index) => {
      const start = index * CHAR_START_INTERVAL_MS;
      return {
        char,
        start,
        end: start + MIN_SCRAMBLE_MS + Math.random() * EXTRA_SCRAMBLE_MS,
      };
    });

    let rafId;
    let lastOutput = '';
    let startedAt = 0;

    const tick = (now) => {
      const elapsed = now - startedAt;
      let settled = 0;

      const output = queue
        .map(({ char, start, end }) => {
          if (elapsed >= end) {
            settled += 1;
            return char;
          }
          if (elapsed >= start) {
            return char === ' ' ? ' ' : randomScrambleChar();
          }
          return '';
        })
        .join('');

      if (output !== lastOutput) {
        lastOutput = output;
        setDisplay(output);
      }

      if (settled === queue.length) return;
      rafId = requestAnimationFrame(tick);
    };

    const timeoutId = setTimeout(() => {
      startedAt = performance.now();
      rafId = requestAnimationFrame(tick);
    }, delay);

    return () => {
      clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [text, animate, delay]);

  return display;
}

function DecryptText({ text, animate, delay, className }) {
  const display = useDecryptedText(text, { animate, delay });

  return (
    <span className={className ? `decrypt ${className}` : 'decrypt'}>
      <span className="decrypt-sizer" aria-hidden="true">
        {text}
      </span>
      <span className="decrypt-value">{display || '\u00A0'}</span>
    </span>
  );
}

function LandingPage() {
  const navigate = useNavigate();

  const [prefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const animate = !prefersReducedMotion;

  const handleTouch = (event) => {
    const element = event.currentTarget;
    element.classList.add('touched');
    setTimeout(() => {
      element.classList.remove('touched');
    }, 300);
  };

  return (
    <div className="landing-container">
      <div className="content-wrapper">
        <div
          className="logo-online-container"
          onClick={() => navigate('/')}
          onTouchStart={handleTouch}
        >
          <span className="logo-text">
            <DecryptText
              text="daviddylan.digital"
              animate={animate}
              delay={200}
            />
          </span>
        </div>
        <div className="button-container">
          <button
            onClick={() => navigate('/portfolio')}
            onTouchStart={handleTouch}
            className="nav-button"
          >
            <DecryptText text="Portfolio" animate={animate} delay={650} />
          </button>
          <button
            onClick={() => navigate('/store')}
            onTouchStart={handleTouch}
            className="nav-button store-button"
          >
            <DecryptText text="Store" animate={animate} delay={800} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default LandingPage;
