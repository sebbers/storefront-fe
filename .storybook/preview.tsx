import type { Decorator, Preview } from "@storybook/nextjs-vite";
import { Geist, Geist_Mono } from "next/font/google";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";

import { Toaster } from "../src/components/ui/sonner";
import { TooltipProvider } from "../src/components/ui/tooltip";

import "../src/app/globals.css";

/** Light/dark from the toolbar: toggles the same `.dark` class the app uses. */
function ThemeRoot({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);
  return <>{children}</>;
}

const withTheme: Decorator = (Story, context) => (
  <ThemeRoot dark={context.globals.theme === "dark"}>
    <Story />
  </ThemeRoot>
);

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

/** Same fonts as the root layout; the variables go on <html> so portals (dialogs, menus) get them. */
if (typeof document !== "undefined") {
  document.documentElement.classList.add(geistSans.variable, geistMono.variable);
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

const withProviders: Decorator = (Story) => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider delay={200}>
      <div className="bg-background p-6 font-sans text-foreground antialiased">
        <Story />
      </div>
      <Toaster />
    </TooltipProvider>
  </QueryClientProvider>
);

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Color mode",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  decorators: [withProviders, withTheme],
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    // Fail the a11y panel on violations (axe), not just warn.
    a11y: { test: "error" },
  },
};

export default preview;
