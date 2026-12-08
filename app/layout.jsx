import '../web/styles.css';

export const metadata = {
  title: 'Pramaan | Kanpur Nagar Civic Assistant',
  description: 'Report and track civic issues in Kanpur Nagar with Pramaan.',
};

export const viewport = { themeColor: '#fcfbf5' };

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
