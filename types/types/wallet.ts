import type { LinkKind, Profile } from "@/types/profile";
import type { WorkCategoryId, WorkNatureId } from "@/lib/work-taxonomy";

export type WalletList = {
  id: string;
  name: string;
};

export type WalletContactView = {
  id: string;
  profile_user_id: string;
  username: string;
  list_id: string | null;
  work_category: WorkCategoryId;
  work_nature: WorkNatureId;
  profile: Pick<
    Profile,
    "full_name" | "job_title" | "company" | "bio" | "photo_url" | "is_published"
  > | null;
  links: { kind: LinkKind; value: string }[];
};
