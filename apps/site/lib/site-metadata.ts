import type { Metadata } from "next";
import { publicContent } from "../content/public-content.generated";
import { SITE_ORIGIN } from "./site-config";

const { identity } = publicContent;

export const siteName = identity.appStoreName;

type PageMetadata = {
  title: string;
  description: string;
  alternates: NonNullable<Metadata["alternates"]> & { canonical: string };
  type?: "article" | "website";
};

export function pageMetadata({ title, description, alternates, type = "website" }: PageMetadata): Metadata {
  const brandedTitle = `${title} — ${siteName}`;
  const socialImage = {
    url: new URL("/og.png", SITE_ORIGIN),
    width: 1732,
    height: 908,
    alt: siteName,
  };

  return {
    title: { absolute: brandedTitle },
    description,
    alternates,
    openGraph: {
      type,
      locale: identity.locale.replace("-", "_"),
      url: new URL(alternates.canonical, SITE_ORIGIN),
      siteName,
      title: brandedTitle,
      description,
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      title: brandedTitle,
      description,
      images: [socialImage],
    },
  };
}
