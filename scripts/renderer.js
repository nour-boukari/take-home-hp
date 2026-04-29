/**
 * renderer.js
 *
 * Pure template engine: reads an offer object's `html` field as a
 * mustache-style template, replaces every {{token}} with the matching
 * field value from the same object, and returns the resulting HTML string.
 *
 * All injected values are HTML-escaped to prevent XSS.
 */
(function (global) {
  'use strict';

  const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
  }

  /**
   * Render a single offer object.
   * @param {object} offerData  Must include an `html` template string
   *                            plus content fields referenced as {{key}}.
   * @returns {string}          Safe HTML string ready for insertion.
   */
  function render(offerData) {
    if (!offerData || typeof offerData.html !== 'string') {
      console.warn('[Renderer] offer object is missing an `html` field', offerData);
      return '';
    }

    return offerData.html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (key === 'html') return ''; // never inject the template into itself
      return key in offerData ? escapeHtml(offerData[key]) : '';
    });
  }

  /**
   * Render an array of offer objects and concatenate the results.
   * @param {object[]} offerArray
   * @returns {string}
   */
  function renderAll(offerArray) {
    return offerArray.map(render).join('');
  }

  global.Renderer = { render, renderAll, escapeHtml };
})(window);
