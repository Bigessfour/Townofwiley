import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { phoneOrEmailValidator } from './phone-or-email.validator';

describe('phoneOrEmailValidator', () => {
  it('allows empty values so required can own emptiness', () => {
    expect(phoneOrEmailValidator(new FormControl(''))).toBeNull();
  });

  it('rejects emails that fail Validators.email', () => {
    expect(phoneOrEmailValidator(new FormControl('not-an-email@'))).toEqual({ email: true });
  });

  it('accepts a normal email or a phone with enough digits', () => {
    expect(phoneOrEmailValidator(new FormControl('clerk@townofwiley.gov'))).toBeNull();
    expect(phoneOrEmailValidator(new FormControl('(719) 555-0100'))).toBeNull();
  });

  it('rejects short phone-like values without @', () => {
    expect(phoneOrEmailValidator(new FormControl('555'))).toEqual({ phoneOrEmail: true });
  });
});
