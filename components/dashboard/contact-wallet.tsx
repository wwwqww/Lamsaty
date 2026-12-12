"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { workCategories, workNatures } from "@/lib/work-taxonomy";
import type { WalletContactView, WalletList } from "@/types/wallet";

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600";

export function ContactWallet({
  ownerId,
  initialLists,
  initialContacts,
}: {
  ownerId: string;
  initialLists: WalletList[];
  initialContacts: WalletContactView[];
}) {
  const [lists, setLists] = useState(initialLists);
  const [contacts, setContacts] = useState(initialContacts);
  const [search, setSearch] = useState("");
  const [selectedList, setSelectedList] = useState("");
  const [category, setCategory] = useState("");
  const [nature, setNature] = useState("");
  const [newListName, setNewListName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return contacts.filter((contact) => {
      const profile = contact.profile;
      const matchesSearch =
        !query ||
        contact.username.toLocaleLowerCase().includes(query) ||
        (profile?.full_name.toLocaleLowerCase().includes(query) ?? false) ||
        (profile?.company.toLocaleLowerCase().includes(query) ?? false) ||
        (profile?.job_title.toLocaleLowerCase().includes(query) ?? false);
      return (
        matchesSearch &&
        (!selectedList || contact.list_id === selectedList) &&
        (!category || contact.work_category === category) &&
        (!nature || contact.work_nature === nature)
      );
    });
  }, [category, contacts, nature, search, selectedList]);

  async function createList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await createClient()
        .from("contact_lists")
        .insert({ owner_id: ownerId, name })
        .select("id,name")
        .single();
      if (error) throw new Error(error.message);
      setLists((current) => [...current, data]);
      setNewListName("");
      setMessage("List created.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not create list.");
    } finally {
      setBusy(false);
    }
  }

  async function moveContact(contactId: string, listId: string) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient()
        .from("contact_wallet")
        .update({ list_id: listId || null })
        .eq("id", contactId)
        .eq("owner_id", ownerId);
      if (error) throw new Error(error.message);
      setContacts((current) =>
        current.map((contact) =>
          contact.id === contactId ? { ...contact, list_id: listId || null } : contact,
        ),
      );
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not move contact.");
    } finally {
      setBusy(false);
    }
  }

  async function removeContact(contactId: string) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient()
        .from("contact_wallet")
        .delete()
        .eq("id", contactId)
        .eq("owner_id", ownerId);
      if (error) throw new Error(error.message);
      setContacts((current) => current.filter((contact) => contact.id !== contactId));
      setMessage("Contact removed.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not remove contact.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/dashboard" className="text-sm font-bold uppercase tracking-[.18em] text-teal-700">Lamsaty</Link>
            <h1 className="mt-1 text-2xl font-bold">Contact wallet</h1>
          </div>
          <Link href="/dashboard" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold">Back to dashboard</Link>
        </header>

        <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">
          <p className="mb-5 text-sm text-slate-600">
            Contacts are shared with your Flutter app and identified by their Supabase account ID, not their displayed name.
            Add contacts by scanning their QR or NFC card in the app.
          </p>
          <form onSubmit={createList} className="mb-5 flex flex-wrap gap-2">
            <input
              className={`${inputClass} min-w-48 flex-1`}
              value={newListName}
              onChange={(event) => setNewListName(event.target.value)}
              maxLength={60}
              placeholder="New list name"
              aria-label="New list name"
            />
            <button disabled={busy || !newListName.trim()} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              Create list
            </button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              className={inputClass}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, company, username"
              aria-label="Search contacts"
            />
            <select className={inputClass} value={selectedList} onChange={(event) => setSelectedList(event.target.value)} aria-label="Filter by list">
              <option value="">All lists</option>
              {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
            </select>
            <select className={inputClass} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by work category">
              <option value="">All work areas</option>
              {workCategories.map((item) => <option key={item.id} value={item.id}>{item.en}</option>)}
            </select>
            <select className={inputClass} value={nature} onChange={(event) => setNature(event.target.value)} aria-label="Filter by work nature">
              <option value="">All work types</option>
              {workNatures.map((item) => <option key={item.id} value={item.id}>{item.en}</option>)}
            </select>
          </div>

          {message && <p role="status" className="mt-4 text-sm text-slate-600">{message}</p>}
          <p className="mb-3 mt-6 text-sm font-semibold">{filteredContacts.length} contacts</p>
          {filteredContacts.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
              {contacts.length ? "No contacts match these filters." : "Your wallet is empty. Scan a QR or NFC card in the Flutter app to add a contact."}
            </p>
          ) : (
            <div className="grid gap-3">
              {filteredContacts.map((contact) => {
                const profile = contact.profile;
                const workCategory = workCategories.find((item) => item.id === contact.work_category)?.en ?? contact.work_category;
                const workNature = workNatures.find((item) => item.id === contact.work_nature)?.en ?? contact.work_nature;
                return (
                  <details key={contact.id} className="rounded-xl border border-slate-200 p-4">
                    <summary className="cursor-pointer list-none">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-semibold">{profile?.full_name || contact.username}</h2>
                          <p className="mt-1 text-sm text-slate-500">
                            {[profile?.job_title, profile?.company, workCategory, workNature].filter(Boolean).join(" · ")}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">@{contact.username}</p>
                        </div>
                        <span className="text-sm text-teal-800">View details</span>
                      </div>
                    </summary>
                    <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                      {profile ? (
                        <>
                          <Detail label="Account ID" value={contact.profile_user_id} />
                          <Detail label="Work area" value={workCategory} />
                          <Detail label="Work type" value={workNature} />
                          <Detail label="Company" value={profile.company} />
                          <Detail label="Job title" value={profile.job_title} />
                          <Detail label="Bio" value={profile.bio} />
                          {contact.links.map((link) => <Detail key={link.kind} label={link.kind} value={link.value} />)}
                        </>
                      ) : (
                        <p className="text-sm text-slate-600">This profile is no longer published; detailed information is unavailable.</p>
                      )}
                      <label className="grid gap-1 text-sm font-medium">
                        Saved list
                        <select
                          className={inputClass}
                          value={contact.list_id ?? ""}
                          disabled={busy}
                          onChange={(event) => void moveContact(contact.id, event.target.value)}
                        >
                          <option value="">No list</option>
                          {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeContact(contact.id)}
                        className="self-end justify-self-start rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                      >
                        Remove contact
                      </button>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="break-words text-sm">{value}</p>
    </div>
  );
}
