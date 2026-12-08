import '../web/styles.css';

export const metadata = {
  title: 'Pramaan | Kanpur Nagar Civic Assistant',
  description: 'Report and track civic issues in Kanpur Nagar with Pramaan.',
};

export const viewport = { themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return <html lang="en" suppressHydrationWarning><head>
    <script dangerouslySetInnerHTML={{__html:`try{const root=document.documentElement;const dark=localStorage.getItem('pramaan-theme')==='dark';root.classList.toggle('dark',dark);root.dataset.theme=dark?'dark':'light'}catch{}`}}/>
  </head><body>{children}</body></html>;
}
