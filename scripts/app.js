/**
 * app.js
 *
 * Bootstraps the HP Offer Tiles Simulator:
 *   1. Fetches data/offers.json
 *   2. Builds the custom serial-number dropdown
 *   3. Renders device card + all offer sections for the default device
 *   4. Wires up the carousel (auto-rotate, prev/next, pause on hover/focus)
 *   5. Wires up the sticky footer dismiss
 *   6. Wires up the event-log clear button
 *   7. Starts impression observation via Tracker
 */
(function () {
  'use strict';

  let offerData = null;
  let currentDeviceLoader = null;

  // ── Carousel module ───────────────────────────────────────────────

  const Carousel = (function () {
    let slides = [];
    let currentIndex = 0;
    let rotateTimer = null;
    let contentEl = null;
    let navEl = null;
    let tileEl = null;
    const INTERVAL_MS = 5000;

    function getSlideEls() {
      return contentEl ? Array.from(contentEl.querySelectorAll('.carousel__slide')) : [];
    }

    function showSlide(index) {
      const slideEls = getSlideEls();
      slideEls.forEach((el, i) => {
        const active = i === index;
        el.classList.toggle('carousel__slide--hidden', !active);
        el.setAttribute('aria-hidden', String(!active));
      });

      // Update the tile's data-offer-id so click/focus tracking stays accurate
      if (tileEl && slides[index]) {
        tileEl.dataset.offerId = slides[index].id;
      }
    }

    function advance(dir) {
      if (slides.length <= 1) return;
      currentIndex = (currentIndex + dir + slides.length) % slides.length;
      showSlide(currentIndex);
      Tracker.trackCarouselSlide(slides[currentIndex].id);
    }

    function startRotation() {
      if (slides.length <= 1) return;
      stopRotation();
      rotateTimer = setInterval(() => advance(1), INTERVAL_MS);
    }

    function stopRotation() {
      clearInterval(rotateTimer);
      rotateTimer = null;
    }

    function init(slideData, content, nav, tile) {
      destroy();

      slides = slideData;
      currentIndex = 0;
      contentEl = content;
      navEl = nav;
      tileEl = tile;

      contentEl.innerHTML = slideData.map((slide) => Renderer.render(slide)).join('');

      showSlide(0);

      if (slideData.length <= 1) {
        navEl.hidden = true;
      } else {
        navEl.hidden = false;
      }

      // Pause on hover / resume on leave
      tileEl.addEventListener('mouseenter', stopRotation);
      tileEl.addEventListener('mouseleave', startRotation);

      // Pause when any element inside the tile has focus (keyboard users)
      tileEl.addEventListener('focusin', stopRotation);
      tileEl.addEventListener('focusout', (e) => {
        if (!tileEl.contains(e.relatedTarget)) startRotation();
      });

      startRotation();
    }

    function destroy() {
      stopRotation();
      slides = [];
      currentIndex = 0;
      if (contentEl) contentEl.innerHTML = '';
    }

    return { init, advance, destroy };
  })();

  // ── Render helpers ────────────────────────────────────────────────

  function renderDevice(device) {
    const img = document.getElementById('device-image');
    const wrap = img.closest('.device-card__image-wrap');

    // Restore shimmer state on every device switch (HTML already has it on first load)
    wrap.classList.add('skeleton');

    const loader = new Image();
    currentDeviceLoader = loader;

    loader.onload = function () {
      if (loader !== currentDeviceLoader) return;
      img.src = device.image;
      img.alt = device.name;
      img.classList.remove('device-card__image--placeholder');
      wrap.classList.remove('skeleton');
    };
    loader.onerror = function () {
      if (loader !== currentDeviceLoader) return;
      img.src = 'assets/images/device-placeholder.png';
      img.alt = '';
      img.classList.add('device-card__image--placeholder');
      wrap.classList.remove('skeleton');
    };
    loader.src = device.image;

    document.getElementById('device-name').textContent = device.name;
    document.getElementById('device-warranty').textContent = device.warrantyStatus;
    document.getElementById('device-product-number').textContent = device.productNumber;
  }

  function renderCarousel(slides) {
    Carousel.init(
      slides.slice(0, 3),
      document.getElementById('carousel-content'),
      document.getElementById('carousel-nav'),
      document.getElementById('carousel-tile')
    );
  }

  function renderStack(stackOffers) {
    document.getElementById('stack-container').innerHTML =
      Renderer.renderAll(stackOffers);
  }

  function renderBanner(bannerOffers) {
    document.getElementById('banner-container').innerHTML =
      Renderer.renderAll(bannerOffers);
  }

  function renderStickyFooter(footerData) {
    const footer = document.getElementById('sticky-footer');
    const titleEl = document.getElementById('footer-title');
    const ctaEl = document.getElementById('footer-cta');
    titleEl.textContent = footerData.title;
    ctaEl.textContent = footerData.ctaLabel;
    ctaEl.href = footerData.ctaUrl;
    ctaEl.dataset.offerId = footerData.id;
    footer.hidden = false;
  }

  function renderOffers(deviceId) {
    const offerSet = offerData.offerSets[deviceId];
    if (!offerSet) {
      console.warn('[App] No offer set found for device', deviceId);
      return;
    }

    // Clear old impressions so re-render fires fresh ones
    Tracker.clearImpressions();
    Carousel.destroy();

    renderCarousel(offerSet.carousel);
    renderStack(offerSet.stack);
    renderBanner(offerSet.youMayAlsoLike);
    renderStickyFooter(offerSet.stickyFooter);

    Tracker.observeImpressions(document.getElementById('main'));
    Tracker.observeImpressions(document.getElementById('sticky-footer'));
  }

  // ── Custom dropdown ───────────────────────────────────────────────

  function buildDropdown(devices) {
    const list = document.getElementById('dropdown-list');
    list.innerHTML = devices
      .map(
        (d, i) =>
          '<li role="option"' +
          ' class="dropdown__option' + (i === 0 ? ' dropdown__option--selected' : '') + '"' +
          ' data-value="' + Renderer.escapeHtml(d.id) + '"' +
          ' aria-selected="' + (i === 0) + '"' +
          (i === 0 ? ' hidden' : '') +
          ' tabindex="-1">' +
          Renderer.escapeHtml(d.label) +
          '</li>'
      )
      .join('');

    document.getElementById('dropdown-value').textContent = devices[0].label;
  }

  function initDropdown() {
    const trigger = document.getElementById('dropdown-trigger');
    const list = document.getElementById('dropdown-list');
    const valueEl = document.getElementById('dropdown-value');
    let isOpen = false;

    function open() {
      isOpen = true;
      trigger.setAttribute('aria-expanded', 'true');
      list.removeAttribute('hidden');
      const firstVisible = list.querySelector('.dropdown__option:not([hidden])');
      if (firstVisible) firstVisible.focus();
    }

    function close() {
      isOpen = false;
      trigger.setAttribute('aria-expanded', 'false');
      list.setAttribute('hidden', '');
      trigger.focus();
    }

    function selectOption(optionEl) {
      const deviceId = optionEl.dataset.value;

      // Update selection state — unhide all, then hide the newly selected one
      list.querySelectorAll('.dropdown__option').forEach((o) => {
        o.setAttribute('aria-selected', 'false');
        o.classList.remove('dropdown__option--selected');
        o.hidden = false;
      });
      optionEl.setAttribute('aria-selected', 'true');
      optionEl.classList.add('dropdown__option--selected');
      optionEl.hidden = true;
      valueEl.textContent = optionEl.textContent.trim();

      const device = offerData.devices.find((d) => d.id === deviceId);
      if (device) {
        renderDevice(device);
        renderOffers(deviceId);
      }

      close();
    }

    trigger.addEventListener('click', () => (isOpen ? close() : open()));

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        open();
      }
    });

    list.addEventListener('click', (e) => {
      const opt = e.target.closest('.dropdown__option');
      if (opt) selectOption(opt);
    });

    list.addEventListener('keydown', (e) => {
      const opts = Array.from(list.querySelectorAll('.dropdown__option:not([hidden])'));
      const idx = opts.indexOf(document.activeElement);

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          opts[Math.min(idx + 1, opts.length - 1)]?.focus();
          break;
        case 'ArrowUp':
          e.preventDefault();
          opts[Math.max(idx - 1, 0)]?.focus();
          break;
        case 'Home':
          e.preventDefault();
          opts[0]?.focus();
          break;
        case 'End':
          e.preventDefault();
          opts[opts.length - 1]?.focus();
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          if (document.activeElement.classList.contains('dropdown__option')) {
            selectOption(document.activeElement);
          }
          break;
        case 'Escape':
          close();
          break;
      }
    });

    document.addEventListener('click', (e) => {
      if (isOpen && !e.target.closest('#serial-dropdown')) close();
    });

    document.addEventListener('focusin', (e) => {
      if (isOpen && !e.target.closest('#serial-dropdown')) close();
    });

  }

  // ── Sticky footer ─────────────────────────────────────────────────

  function initStickyFooter() {
    document.getElementById('footer-close').addEventListener('click', () => {
      const footer = document.getElementById('sticky-footer');
      footer.hidden = true;
      document.body.style.paddingBottom = '0';
    });
  }

  // ── Event log clear ───────────────────────────────────────────────

  function initEventLog() {
    document.getElementById('event-log-clear').addEventListener('click', () => {
      document.getElementById('event-log-list').innerHTML = '';
    });

    const panel = document.getElementById('event-log');
    const toggle = document.getElementById('event-log-toggle');
    toggle.addEventListener('click', () => {
      const collapsed = panel.classList.toggle('event-log--collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Expand event log' : 'Collapse event log');
    });
  }

  // ── Bootstrap ────────────────────────────────────────────────────

  async function init() {
    try {
      const res = await fetch('data/offers.json');
      if (!res.ok) throw new Error('Failed to load offers.json: ' + res.status);
      offerData = await res.json();
    } catch (err) {
      console.error('[App] Could not load offer data.', err);
      return;
    }

    const firstDevice = offerData.devices[0];

    buildDropdown(offerData.devices);
    renderDevice(firstDevice);
    renderOffers(firstDevice.id);

    initDropdown();
    initStickyFooter();
    initEventLog();

    document.getElementById('carousel-prev').addEventListener('click', () => Carousel.advance(-1));
    document.getElementById('carousel-next').addEventListener('click', () => Carousel.advance(1));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
