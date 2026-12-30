import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { InstallPromptCapture } from "@/components/InstallAppButton";
import "./globals.css";

export const metadata: Metadata = {
  title: "DY Tech Space",
  description:
    "Um espaço pessoal para organizar projetos, tarefas e planos de estudo.",
  applicationName: "DY Tech Space",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "DY Tech Space",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#f6ead8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="praia" data-mode="light" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "try{var p=JSON.parse(localStorage.getItem('dy-tech-space-theme')||'{}');var t=['praia','mata','ipe','padrao'].includes(p.theme)?p.theme:'praia';var m=['light','dark'].includes(p.mode)?p.mode:'light';document.documentElement.dataset.theme=t;document.documentElement.dataset.mode=m;document.documentElement.style.colorScheme=m}catch(e){}" }} />
        {children}
        <ServiceWorkerRegister />
        <InstallPromptCapture />
      </body>
    </html>
  );
}
