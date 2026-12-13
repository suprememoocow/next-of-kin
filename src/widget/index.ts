import { NokForm } from './nok-form';

export { NokForm };

if (!customElements.get('nok-form')) {
  customElements.define('nok-form', NokForm);
}

declare global {
  interface HTMLElementTagNameMap {
    'nok-form': NokForm;
  }
}
