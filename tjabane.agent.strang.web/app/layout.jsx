import "./globals.css";

export const metadata = {
  title: "Tjabane Math Studio",
  description: "A creative 3D math and learning studio."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
