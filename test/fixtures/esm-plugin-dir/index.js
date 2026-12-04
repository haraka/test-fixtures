export function register() {
  this.registered = true
}

export function hook_connect(next) {
  next()
}
