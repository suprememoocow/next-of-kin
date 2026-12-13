/**
 * Default styles. Everything a club might want to change is a --nok-* custom
 * property (custom properties inherit into shadow DOM), and every element worth
 * restyling is exposed as a ::part(). See docs/styling.md.
 */
export const styles = /* css */ `
:host {
  display: block;
  box-sizing: border-box;
  max-width: var(--nok-max-width, 42rem);
  font-family: var(--nok-font-family, inherit);
  font-size: var(--nok-font-size, 1rem);
  line-height: 1.5;
  color: var(--nok-text, inherit);
  background: var(--nok-bg, transparent);
  /* Set to "dark" on dark themes so date pickers and scrollbars match. */
  color-scheme: var(--nok-color-scheme, normal);
}
:host([hidden]) { display: none; }
*, *::before, *::after { box-sizing: inherit; }
[hidden] { display: none !important; }

form { display: grid; gap: calc(var(--nok-spacing, 1rem) * 1.5); }

.intro, .required-note { margin: 0; }
.required-note, .hint, .section-desc { color: var(--nok-muted, #5b6573); font-size: 0.9em; }

fieldset {
  margin: 0;
  padding: var(--nok-spacing, 1rem);
  border: 1px solid var(--nok-border, #c9d1db);
  border-radius: var(--nok-radius, 8px);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: var(--nok-spacing, 1rem);
}
legend {
  padding: 0 0.35em;
  font-weight: 700;
  font-size: 1.1em;
  font-family: var(--nok-heading-font-family, inherit);
}
.section-desc { grid-column: 1 / -1; margin: 0; }

.field { display: flex; flex-direction: column; gap: 0.3em; min-width: 0; }
.field.wide, .field.checkbox { grid-column: 1 / -1; }
.hint, .error { margin: 0; }
label { font-weight: 600; }
.req { color: var(--nok-error, #b42318); margin-left: 0.15em; }

input:not([type='checkbox']), select, textarea {
  width: 100%;
  font: inherit;
  color: var(--nok-input-text, #1b1f24);
  background: var(--nok-input-bg, #fff);
  border: 1px solid var(--nok-border, #c9d1db);
  border-radius: var(--nok-input-radius, var(--nok-radius, 8px));
  padding: 0.55em 0.7em;
  min-height: 2.75em;
}
textarea { resize: vertical; min-height: 5em; }
input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, a:focus-visible,
.summary:focus-visible, .success:focus-visible {
  outline: 3px solid var(--nok-focus, var(--nok-primary, #0b6bcb));
  outline-offset: 2px;
}
[aria-invalid='true'] { border-color: var(--nok-error, #b42318) !important; }

.field.checkbox { flex-direction: row; align-items: flex-start; gap: 0.65em; flex-wrap: wrap; }
.field.checkbox input {
  width: 1.25em; height: 1.25em; margin: 0.15em 0 0; flex: none;
  accent-color: var(--nok-primary, #0b6bcb);
}
.field.checkbox label { font-weight: 400; flex: 1 1 0; min-width: 0; }
.field.checkbox .error { flex-basis: 100%; padding-left: 1.9em; }

a { color: var(--nok-link, var(--nok-primary, #0b6bcb)); }

.error { color: var(--nok-error, #b42318); font-weight: 600; font-size: 0.9em; }

.summary {
  border: 2px solid var(--nok-error, #b42318);
  border-radius: var(--nok-radius, 8px);
  padding: var(--nok-spacing, 1rem);
}
.summary p { margin: 0 0 0.5em; font-weight: 700; }
.summary ul { margin: 0; padding-left: 1.25em; }
.summary a { color: var(--nok-error, #b42318); }

.visually-hidden {
  position: absolute !important; left: -10000px; width: 1px; height: 1px; overflow: hidden;
}

.actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--nok-spacing, 1rem); }
button {
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  color: var(--nok-primary-contrast, #fff);
  background: var(--nok-primary, #0b6bcb);
  border: 0;
  border-radius: var(--nok-button-radius, var(--nok-radius, 8px));
  padding: 0.7em 1.4em;
  min-height: 2.75em;
}
button:hover:not(:disabled) { filter: brightness(1.08); }
button:disabled { opacity: 0.65; cursor: progress; }
button.secondary {
  color: var(--nok-primary, #0b6bcb);
  background: transparent;
  border: 2px solid currentColor;
}
.status { margin: 0; }
.status.is-error { color: var(--nok-error, #b42318); font-weight: 600; }

.success {
  border: 2px solid var(--nok-success, #067647);
  border-radius: var(--nok-radius, 8px);
  padding: calc(var(--nok-spacing, 1rem) * 1.25);
  display: grid;
  gap: var(--nok-spacing, 1rem);
  justify-items: start;
}
.success p { margin: 0; }
.success .title { font-weight: 700; color: var(--nok-success, #067647); font-size: 1.1em; }

.config-error { color: var(--nok-error, #b42318); border: 2px dashed currentColor; padding: 1rem; }
`;
