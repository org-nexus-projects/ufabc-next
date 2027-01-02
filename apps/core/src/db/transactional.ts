import { AsyncLocalStorage } from 'node:async_hooks';

import { db as rootDb, type Database } from './client.js';

type TransactionOptions = Parameters<Database['transaction']>[1];
type AsyncMethod<This, Args extends unknown[], Return> = (
  this: This,
  ...args: Args
) => Promise<Return>;

const clientContext = new AsyncLocalStorage<Database>();

export function getCurrentClient() {
  return clientContext.getStore() ?? rootDb;
}

export function Transactional<This, Args extends unknown[], Return>(
  options?: TransactionOptions
) {
  return function decorateMethod(
    target: AsyncMethod<This, Args, Return>,
    _context: ClassMethodDecoratorContext<This, AsyncMethod<This, Args, Return>>
  ): AsyncMethod<This, Args, Return> {
    return function transactionalMethod(
      this: This,
      ...args: Args
    ): Promise<Return> {
      return getCurrentClient().transaction(
        (transaction) =>
          clientContext.run(transaction, () => target.apply(this, args)),
        options
      );
    };
  };
}
