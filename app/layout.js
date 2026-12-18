import './globals.css';

export const metadata = {
  title: 'Arbiter — Every dispute, decided with evidence',
  description: 'A payment dispute resolution agent built to make evidence-based recommendations.',
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
