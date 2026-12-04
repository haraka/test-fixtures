import { DENY } from '@haraka/constants'

export function register() {
  this.register_hook('mail', 'mail_deny')
  this.registered = true
}

export function mail_deny(next) {
  next(DENY, `${this.name} says no`)
}
