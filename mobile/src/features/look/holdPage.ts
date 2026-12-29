import { createContext } from 'react';

/** Lets a page's buttons say something covers the page, so its video waits. */
export const HoldPage = createContext<(held: boolean) => void>(() => undefined);
