import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AprovaApp } from "@/aprova/AprovaShell";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "APROVA — Organize seus estudos para o ENEM" },
      {
        name: "description",
        content:
          "Painel de estudos para o ENEM com metas, cronômetro Pomodoro, sons de concentração, biblioteca colaborativa, dúvidas e comunidade.",
      },
      { property: "og:title", content: "APROVA — Organize seus estudos para o ENEM" },
      {
        property: "og:description",
        content:
          "Painel de estudos para o ENEM com metas, cronômetro Pomodoro, sons de concentração, biblioteca colaborativa, dúvidas e comunidade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index(): ReactElement {
  return <AprovaApp />;
}
