export const metadata = {
  title: 'Epiplex',
  description: 'Turn a flat plan into a 3D model you can explore.',
};

import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
