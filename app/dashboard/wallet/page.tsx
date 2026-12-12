import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ContactWallet } from "@/components/dashboard/contact-wallet";
import type { WalletContactView, WalletList } from "@/types/wallet";

export const dynamic = "force-dynamic";

export default async function ContactWalletPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [listsResult, contactsResult] = await Promise.all([
    supabase.from("contact_lists").select("id,name").eq("owner_id", user.id).order("created_at"),
    supabase
      .from("contact_wallet")
      .select("id,profile_user_id,username,list_id,work_category,work_nature")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
  ]);
  if (listsResult.error) throw new Error(`Could not load contact lists: ${listsResult.error.message}`);
  if (contactsResult.error) throw new Error(`Could not load contacts: ${contactsResult.error.message}`);

  const userIds = [...new Set((contactsResult.data ?? []).map((contact) => contact.profile_user_id))];
  const [profilesResult, linksResult] = userIds.length
    ? await Promise.all([
        supabase
          .from("profiles")
          .select("user_id,full_name,job_title,company,bio,photo_url,is_published")
          .in("user_id", userIds),
        supabase
          .from("links")
          .select("user_id,kind,value")
          .in("user_id", userIds)
          .order("sort_order"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (profilesResult.error) throw new Error(`Could not load contact profiles: ${profilesResult.error.message}`);
  if (linksResult.error) throw new Error(`Could not load contact links: ${linksResult.error.message}`);

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.user_id, profile]));
  const links = linksResult.data ?? [];
  const contacts: WalletContactView[] = (contactsResult.data ?? []).map((contact) => ({
    ...contact,
    profile: profiles.get(contact.profile_user_id) ?? null,
    links: links
      .filter((link) => link.user_id === contact.profile_user_id)
      .map((link) => ({ kind: link.kind, value: link.value })),
  }));

  return (
    <ContactWallet
      ownerId={user.id}
      initialLists={(listsResult.data ?? []) as WalletList[]}
      initialContacts={contacts}
    />
  );
}
