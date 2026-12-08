import Pramaan from '../../web/main';

// Keep the conversation mounted across navigation so uploads and in-flight
// requests stay in memory, outside URLs and browser storage.
export default function ResidentLayout({ children }) {
  return <><Pramaan/>{children}</>;
}
