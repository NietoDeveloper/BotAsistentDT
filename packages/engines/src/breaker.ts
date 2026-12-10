/** Circuit breaker mínimo: tras `threshold` fallos seguidos se abre `cooldownMs`; luego deja pasar una prueba. */
export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  constructor(private readonly threshold = 5, private readonly cooldownMs = 15_000, private readonly now: () => number = Date.now) {}

  get isOpen(): boolean {
    return this.failures >= this.threshold && this.now() - this.openedAt < this.cooldownMs;
  }
  success() { this.failures = 0; }
  failure() {
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }
}
