export const SECURING_FAILED = 'This browser could not finish securing your password. Close other tabs, then try again.';

export class PasswordSecuringError extends Error {
  constructor() {
    super(SECURING_FAILED);
    this.name = 'PasswordSecuringError';
  }
}

export const SECURING_TOO_LONG = 'Securing your password is taking too long on this device.';

export class SecuringTooLongError extends PasswordSecuringError {
  constructor() {
    super();
    this.message = `${SECURING_TOO_LONG} Try again.`;
    this.name = 'SecuringTooLongError';
  }
}
