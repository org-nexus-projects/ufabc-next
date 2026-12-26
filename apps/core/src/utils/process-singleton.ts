import { ProcessSingletonNotRegistered } from '@/errors/custom-errors.js';

export class ProcessSingleton<T> {
  private readonly name: string;
  private instance: T | undefined;

  constructor(name: string) {
    this.name = name;
  }

  register(instance: T) {
    this.instance = instance;
  }

  get() {
    if (this.instance === undefined) {
      throw new ProcessSingletonNotRegistered(this.name);
    }

    return this.instance;
  }
}
