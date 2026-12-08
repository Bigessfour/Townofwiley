import { AbstractControl, ValidationErrors, Validators } from '@angular/forms';

/** Accept a phone (7+ digits) or a valid email when `@` is present. */
export function phoneOrEmailValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) {
    return null;
  }

  if (value.includes('@')) {
    return Validators.email(control);
  }

  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 ? null : { phoneOrEmail: true };
}
