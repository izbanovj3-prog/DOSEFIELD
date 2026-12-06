/** Vite `?raw` imports of committed JSON (used by the Evidence page; parsed at runtime, no fetch). */
declare module '*.json?raw' {
  const content: string;
  export default content;
}
