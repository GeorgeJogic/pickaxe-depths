export type ServiceToken<T> = symbol & { readonly __type?: T };

export function createToken<T>(description: string): ServiceToken<T> {
  return Symbol(description) as ServiceToken<T>;
}

export class Container {
  private readonly instances = new Map<symbol, unknown>();

  register<T>(token: ServiceToken<T>, instance: T): void {
    if (this.instances.has(token)) {
      throw new Error(`Service already registered for token: ${String(token.description)}`);
    }
    this.instances.set(token, instance);
  }

  override<T>(token: ServiceToken<T>, instance: T): void {
    this.instances.set(token, instance);
  }

  resolve<T>(token: ServiceToken<T>): T {
    if (!this.instances.has(token)) {
      throw new Error(`Service not found for token: ${String(token.description)}`);
    }
    return this.instances.get(token) as T;
  }

  has<T>(token: ServiceToken<T>): boolean {
    return this.instances.has(token);
  }

  clear(): void {
    this.instances.clear();
  }
}