import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { headers } from "next/headers";
import { getPublishedProfile } from "@/lib/firebase/profiles";
import { preferredProfileLanguage } from "@/lib/language";
import { ProfileCard } from "@/components/profile/profile-card";
import { getCanonicalSiteUrl } from "@/lib/firebase/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const getProfile = cache(async (username: string) => {
  try {
    return await getPublishedProfile(username);
  } catch (reason) {
    console.error("[public-profile] Failed to load profile", {
      username,
      name: reason instanceof Error ? reason.name : "UnknownError",
      message: reason instanceof Error ? reason.message : undefined,
    });
    throw reason;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const result = await getProfile(username);
  if (!result) return { title: "Profile not found" };
  const { profile } = result;
  const description = profile.bio || [profile.job_title, profile.company].filter(Boolean).join(" — ");
  const siteUrl = getCanonicalSiteUrl();
  const image = `${siteUrl}/${profile.username}/opengraph-image`;
  return {
    title: `${profile.full_name}${profile.company ? ` — ${profile.company}` : ""}`,
    description: description.slice(0, 160),
    openGraph: { title: profile.full_name, description, images: [image], type: "profile", url: `${siteUrl}/${profile.username}` },
    twitter: { card: "summary_large_image", title: profile.full_name, description, images: [image] },
  };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const result = await getProfile(username);
  if (!result) notFound();
  if (result.profile.username !== username) redirect(`/${result.profile.username}`);
  const requestHeaders = await headers();
  const defaultLanguage = preferredProfileLanguage(requestHeaders.get("accept-language"));
  return <ProfileCard {...result} defaultLanguage={defaultLanguage} />;
}
