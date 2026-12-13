# Styling the form

`<nok-form>` uses shadow DOM, so your website's CSS can't break its layout by accident. You can still style it in two ways:

1. **CSS custom properties** (variables) for colours, fonts, corners and spacing. These cover most needs.
2. **`::part()` selectors** for anything else.

By default the form uses your page's font and text colour, so it often looks right without any styling.

## Custom properties

Set them on the `nok-form` element (or any ancestor):

```css
nok-form {
  --nok-primary: #c8102e;
  --nok-font-family: 'Montserrat', sans-serif;
  --nok-radius: 4px;
}
```

| Property | Default | Used for |
| --- | --- | --- |
| `--nok-primary` | `#0b6bcb` | Button background, links, focus ring, checkbox tick |
| `--nok-primary-contrast` | `#fff` | Button text |
| `--nok-font-family` | inherit | All text |
| `--nok-heading-font-family` | inherit | Section headings (legends) |
| `--nok-font-size` | `1rem` | Base text size |
| `--nok-text` | inherit | Text colour |
| `--nok-muted` | `#5b6573` | Hints and descriptions |
| `--nok-bg` | transparent | Background of the whole form |
| `--nok-input-bg` | `#fff` | Input background |
| `--nok-input-text` | `#1b1f24` | Input text |
| `--nok-border` | `#c9d1db` | Input and section borders |
| `--nok-radius` | `8px` | Corner radius for sections, inputs and buttons |
| `--nok-input-radius` | `--nok-radius` | Corner radius for inputs only |
| `--nok-button-radius` | `--nok-radius` | Corner radius for buttons only |
| `--nok-spacing` | `1rem` | Gaps and padding |
| `--nok-max-width` | `42rem` | Maximum width of the form |
| `--nok-error` | `#b42318` | Error messages and invalid borders |
| `--nok-success` | `#067647` | Success message |
| `--nok-link` | `--nok-primary` | Links |
| `--nok-focus` | `--nok-primary` | Focus outline |
| `--nok-color-scheme` | `normal` | Set to `dark` on dark backgrounds so date pickers and checkboxes match |

## Parts

| Part | Element |
| --- | --- |
| `form` | The `<form>` |
| `intro` | The opening paragraph |
| `fieldset` | Each section |
| `legend` | Each section heading |
| `field` | The wrapper around one label + input |
| `label` | Field labels and consent text |
| `input` | Every text input, `select` and `textarea` |
| `select`, `textarea` | Also set on those elements, to target them specifically |
| `checkbox` | Consent checkboxes |
| `hint` | Hints and section descriptions |
| `error` | Inline error messages |
| `error-summary` | The box listing all errors |
| `button` | Submit and "Submit again" buttons |
| `status` | Progress and error messages next to the button |
| `success` | The thank-you message |

```css
nok-form::part(button) {
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
nok-form::part(legend) {
  color: #c8102e;
}
nok-form::part(input):focus {
  box-shadow: 0 0 0 3px rgb(200 16 46 / 0.25);
}
```

`::part()` can't reach inside a part (e.g. `::part(field) label` doesn't work). Every element you are likely to want is a part of its own.

## Example themes

### Light, rounded, outdoorsy

```css
nok-form {
  --nok-primary: #2e7d4f;
  --nok-radius: 14px;
  --nok-border: #d6cfb8;
  --nok-input-bg: #fffef9;
  --nok-heading-font-family: Georgia, serif;
}
```

### Dark, sharp, high-contrast

```css
nok-form {
  --nok-primary: #f59e0b;
  --nok-primary-contrast: #111827;
  --nok-text: #e5e7eb;
  --nok-muted: #9ca3af;
  --nok-border: #374151;
  --nok-input-bg: #1f2937;
  --nok-input-text: #f9fafb;
  --nok-error: #f87171;
  --nok-success: #34d399;
  --nok-radius: 2px;
  --nok-color-scheme: dark;
}
nok-form::part(button) { text-transform: uppercase; letter-spacing: 0.06em; }
nok-form::part(legend) { color: #f59e0b; }
```

On a dark theme, also add `turnstile-theme="dark"` to the element.

Run `npm run dev` to see both themes side by side in the demo.

## Accessibility

If you change colours, keep enough contrast: at least 4.5:1 for text, including button text against `--nok-primary` and `--nok-error` against your background. [WebAIM's contrast checker](https://webaim.org/resources/contrastchecker/) helps. Don't remove the focus outline. People who use a keyboard depend on it.

## Events

The element fires two events you can use for analytics. Neither includes any personal information.

```js
const form = document.querySelector('nok-form');
form.addEventListener('nok-submitted', () => {
  /* e.g. track a conversion */
});
form.addEventListener('nok-error', (e) => console.log(e.detail.error)); // 'invalid', 'captcha', 'network', ...
```
