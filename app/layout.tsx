import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
export const metadata = {
  title: "OnePercent — Fitness tracker",
  description: "Your daily training, nutrition and progress journal.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(() => {
          let choice;
          try { choice = localStorage.getItem('onepercent-theme') } catch {}
          document.documentElement.dataset.theme = choice || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        })()`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
