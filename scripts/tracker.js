/**
 * tracker.js
 *
 * Customer event tracking for the HP Offer Tiles Simulator.
 *
 * Captured events:
 *   offer_impression — tile enters viewport at ≥50% visibility (IntersectionObserver)
 *   offer_click      — any click on or inside a [data-offer-id] element
 *   offer_focus      — keyboard/mouse focus reaches a [data-offer-id] element
 *
 * All events are logged to:
 *   1. The browser console via console.log
 *   2. The on-page #event-log-list panel (newest first)
 *
 * Event schema:
 *   {
 *     type:        "offer_impression" | "offer_click" | "offer_focus",
 *     offerId:     string,
 *     timestamp:   ISO-8601 string,
 *     element:     tag name of the element that triggered the event,
 *     [targetClass]: CSS classes on the clicked element (click only)
 *   }
 */
(function (global) {
  'use strict';

  const logListEl = document.getElementById('event-log-list');

  /* Track which offer IDs have already fired an impression this session.
     Cleared on dropdown change so re-renders generate fresh impressions. */
  const seenImpressions = new Set();

  let impressionObserver = null;

  // ── Core tracking function ────────────────────────────────────────

  function track(eventType, payload) {
    const event = {
      type: eventType,
      timestamp: new Date().toISOString(),
      ...payload,
    };

    console.log('[HP Event]', event);
    appendToLog(event);
  }

  // ── On-page log rendering ─────────────────────────────────────────

  function appendToLog(event) {
    if (!logListEl) return;

    const li = document.createElement('li');
    li.className = 'event-log__item event-log__item--' + event.type;

    const time = new Date(event.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    li.innerHTML =
      '<span class="event-log__type">' + safe(event.type) + '</span>' +
      '<span class="event-log__offer-id">' + safe(event.offerId || '') + '</span>' +
      '<time class="event-log__time" datetime="' + event.timestamp + '">' + safe(time) + '</time>';

    logListEl.prepend(li);
  }

  function safe(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ── Impression tracking (IntersectionObserver) ────────────────────

  /**
   * Observe all [data-offer-id] elements inside `rootEl` for viewport entry.
   * Returns the observer so the caller can disconnect it before re-rendering.
   */
  function observeImpressions(rootEl) {
    if (impressionObserver) {
      impressionObserver.disconnect();
    }

    impressionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const offerId = entry.target.dataset.offerId;
          if (!offerId || seenImpressions.has(offerId)) return;

          seenImpressions.add(offerId);
          track('offer_impression', {
            offerId,
            element: entry.target.tagName,
          });
        });
      },
      { threshold: 0.5 }
    );

    rootEl.querySelectorAll('[data-offer-id]').forEach((el) => {
      impressionObserver.observe(el);
    });

    return impressionObserver;
  }

  /**
   * Explicitly track an impression for a specific offer ID (used by the
   * carousel when the active slide changes via auto-rotate or manual nav).
   */
  function trackCarouselSlide(offerId) {
    if (!offerId || seenImpressions.has(offerId)) return;
    seenImpressions.add(offerId);
    track('offer_impression', { offerId, element: 'carousel-slide' });
  }

  /** Call this on dropdown change so every new render produces fresh impressions. */
  function clearImpressions() {
    seenImpressions.clear();
  }

  // ── Click tracking (event delegation on document) ─────────────────

  document.addEventListener('click', (e) => {
    const tile = e.target.closest('[data-offer-id]');
    if (!tile) return;

    track('offer_click', {
      offerId: tile.dataset.offerId,
      element: e.target.tagName,
      targetClass: e.target.className || undefined,
    });
  });

  // ── Focus tracking (event delegation on document) ─────────────────

  document.addEventListener('focusin', (e) => {
    const tile = e.target.closest('[data-offer-id]');
    if (!tile) return;

    track('offer_focus', {
      offerId: tile.dataset.offerId,
      element: e.target.tagName,
    });
  });

  // ── Expose public API ─────────────────────────────────────────────

  global.Tracker = {
    track,
    observeImpressions,
    trackCarouselSlide,
    clearImpressions,
  };
})(window);
