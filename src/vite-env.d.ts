/// <reference types="vite/client" />

declare module 'virtual:zynocs-architecture' {
  import type { SystemArchitectureSnapshot } from '../server/architectureScanner';
  const snapshot: SystemArchitectureSnapshot;
  export default snapshot;
}
