import type { ReactElement } from "react";
import authSpaceBg from "@/assets/auth-space-bg.png";

export function AuthArtwork(): ReactElement {
  return (
    <img
      className="auth-artwork"
      src={authSpaceBg}
      alt=""
      aria-hidden="true"
    />
  );
}
