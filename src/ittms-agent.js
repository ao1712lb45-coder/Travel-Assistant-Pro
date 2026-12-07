(function (root) {
  'use strict';
  const DEFAULT = '3004C5';
  const key = 'travelIttmsAgentPreference';
  const normalize = value => String(value ?? '').trim();
  function apply(value, agent = DEFAULT) {
    try {
      const url = new URL(value);
      if (url.hostname !== 'itinerary.ittms.com.tw' || !['http:','https:'].includes(url.protocol)) return value;
      if (normalize(agent)) url.searchParams.set('agt_no', normalize(agent));
      else url.searchParams.delete('agt_no');
      return url.toString();
    } catch (_) { return value; }
  }
  function build(code, agent = DEFAULT) {
    const value = normalize(code).toUpperCase();
    return value ? apply(`https://itinerary.ittms.com.tw/?travel_no=${encodeURIComponent(value)}`, agent) : '';
  }
  function selected() {
    const useDefault = root.document?.getElementById('ittmsUseDefault');
    return !useDefault || useDefault.checked ? DEFAULT : normalize(root.document.getElementById('ittmsCustomAgent')?.value);
  }
  function install() {
    const checkbox = root.document.getElementById('ittmsUseDefault');
    const input = root.document.getElementById('ittmsCustomAgent');
    if (!checkbox || !input) return;
    try {
      const saved = JSON.parse(root.localStorage.getItem(key) || 'null');
      if (saved) { checkbox.checked = saved.useDefault !== false; input.value = normalize(saved.custom); }
    } catch (_) {}
    input.disabled = checkbox.checked;
    const update = () => {
      input.disabled = checkbox.checked;
      try { root.localStorage.setItem(key, JSON.stringify({useDefault:checkbox.checked, custom:input.value})); } catch (_) {}
      const field = root.document.getElementById('url');
      if (field?.value) field.value = apply(field.value, selected());
      root.document.getElementById('generateCopy')?.click();
    };
    checkbox.addEventListener('change', update);
    input.addEventListener('input', update);
  }
  const api = { apply, build, selected, rewrite:value=>apply(value, selected()), itinerary:code=>build(code, selected()) };
  root.TravelIttmsAgent = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root.document) root.document.addEventListener('DOMContentLoaded', install);
})(globalThis);
